import { describe, expect, it } from 'vitest';
import {
  LIVE_STATES, MAX_SCREENS, SCREEN_COLS, SCREEN_GAP, SCREEN_H, SCREEN_ROWS, SCREEN_SILL_Y, SCREEN_W,
  WALL_IDLE_WORDS, hasLiveScreen, pickScreenRows, screenLinesOf, screenSlots, wallHeadline, type ScreenRow,
} from './officeScreens';
import type { AgentState } from './agentState';

const row = (id: string, state: AgentState, extra: Partial<ScreenRow> = {}): ScreenRow => ({
  id, name: id, state, line: `${id} line`, age: '5m', ...extra,
});

describe('where the panels hang', () => {
  it('hangs one panel per place on the grid', () => {
    expect(screenSlots(188, -111).length).toBe(SCREEN_COLS * SCREEN_ROWS);
    expect(MAX_SCREENS).toBe(SCREEN_COLS * SCREEN_ROWS);
  });

  it('centres the wall on the x it was given', () => {
    const s = screenSlots(188, -111);
    const xs = s.map((p) => p.x);
    expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(188, 6);
  });

  it('puts every panel on the wall’s own plane', () => {
    expect(screenSlots(188, -111).every((p) => p.z === -111)).toBe(true);
  });

  it('reads top-down: row 0 is the HIGHEST, so the first panel is where the eye lands', () => {
    const s = screenSlots(188, -111);
    const top = s.filter((p) => p.row === 0).map((p) => p.y);
    const next = s.filter((p) => p.row === 1).map((p) => p.y);
    expect(Math.min(...top)).toBeGreaterThan(Math.max(...next));
  });

  it('keeps the lowest panel clear of a body’s head height', () => {
    const lowest = Math.min(...screenSlots(188, -111).map((p) => p.y));
    expect(lowest - SCREEN_H / 2).toBeCloseTo(SCREEN_SILL_Y, 6);
  });

  it('leaves a real gap between panels rather than butting them together', () => {
    const s = screenSlots(188, -111).filter((p) => p.row === 0).map((p) => p.x).sort((a, b) => a - b);
    expect(s[1] - s[0]).toBeCloseTo(SCREEN_W + SCREEN_GAP, 6);
  });

  it('is laid out from numbers, so moving the wall moves every panel with it', () => {
    const a = screenSlots(188, -111);
    const b = screenSlots(200, -50);
    expect(b.map((p) => p.x - 12)).toEqual(a.map((p) => p.x));
    expect(b.every((p) => p.z === -50)).toBe(true);
  });
});

describe('who gets a panel', () => {
  it('only an agent with something live — idle and offline have no work to show', () => {
    expect(hasLiveScreen(row('a', 'working'))).toBe(true);
    expect(hasLiveScreen(row('a', 'blocked'))).toBe(true);
    expect(hasLiveScreen(row('a', 'review'))).toBe(true);
    expect(hasLiveScreen(row('a', 'idle'))).toBe(false);
    expect(hasLiveScreen(row('a', 'offline'))).toBe(false);
  });

  it('LIVE_STATES says exactly that and nothing more', () => {
    expect([...LIVE_STATES].sort()).toEqual(['blocked', 'review', 'working']);
  });

  it('the most urgent fill the wall first', () => {
    const picked = pickScreenRows([row('w', 'working'), row('b', 'blocked'), row('r', 'review')]);
    expect(picked.map((p) => p.id)).toEqual(['b', 'r', 'w']);
  });

  it('never more panels than the wall has', () => {
    const many = Array.from({ length: 20 }, (_, i) => row(`a${i}`, 'working'));
    expect(pickScreenRows(many).length).toBe(MAX_SCREENS);
  });

  it('equally urgent agents keep the order they came in, so the wall does not reshuffle on a refresh', () => {
    const rows = [row('one', 'working'), row('two', 'working'), row('three', 'working')];
    expect(pickScreenRows(rows, 3).map((p) => p.id)).toEqual(['one', 'two', 'three']);
    expect(pickScreenRows(rows, 3).map((p) => p.id)).toEqual(pickScreenRows(rows, 3).map((p) => p.id));
  });

  it('an office where nobody is working shows NO panels, not a wall of blanks', () => {
    expect(pickScreenRows([row('a', 'idle'), row('b', 'offline')])).toEqual([]);
  });

  it('a cap of zero or less shows nothing and does not throw', () => {
    expect(pickScreenRows([row('a', 'working')], 0)).toEqual([]);
    expect(pickScreenRows([row('a', 'working')], -3)).toEqual([]);
  });

  it('changes nothing about the array it was handed', () => {
    const rows = [row('w', 'working'), row('b', 'blocked')];
    const before = rows.map((r) => r.id);
    pickScreenRows(rows);
    expect(rows.map((r) => r.id)).toEqual(before);
  });
});

describe('what one panel says', () => {
  it('leads with who it is', () => {
    expect(screenLinesOf(row('Lead', 'working'))[0]).toBe('Lead');
  });

  it('shows the branch when git gave one', () => {
    expect(screenLinesOf(row('Lead', 'working', { branch: 'agent/lead/x' }))).toContain('agent/lead/x');
  });

  it('shows no branch line at all when git gave none — never an empty row', () => {
    expect(screenLinesOf(row('Lead', 'working')).every((l) => l.length > 0)).toBe(true);
  });

  it('says how long ago in words, on its own line: a corner is unreadable across a room', () => {
    expect(screenLinesOf(row('Lead', 'working', { age: '3h' }))).toContain('last commit 3h ago');
  });

  it('leaves the age line out when there is no age to give', () => {
    const lines = screenLinesOf(row('Lead', 'working', { age: '' }));
    expect(lines.some((l) => l.startsWith('last commit'))).toBe(false);
  });
});

describe('the wall’s own header', () => {
  it('says plainly when nobody is working, rather than going blank', () => {
    expect(wallHeadline(0, 0)).toBe(WALL_IDLE_WORDS);
  });

  it('counts the working when they all fit', () => {
    expect(wallHeadline(6, 4)).toBe('4 working');
  });

  it('says what it is NOT showing when more are working than fit', () => {
    expect(wallHeadline(6, 11)).toBe('6 of 11 working — the most urgent fill the wall');
  });
});
