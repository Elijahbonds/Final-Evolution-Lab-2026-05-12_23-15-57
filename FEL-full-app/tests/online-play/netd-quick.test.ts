// lane/hoops-online: PICKUP GAMES — netd's quick-match queue (server/netd/src/quick.ts), no socket.
import { describe, it, expect } from 'vitest';
import { QuickQueue, QUICK_MODES, QUICK_FEATURES } from '../../server/netd/src/quick';

let n = 0;
const rand = () => `r${(++n).toString(36)}`;
const T = 5_000_000;
const w = (id: string, mode = 'onevone', at = T, pub = `pub-${id}`) => ({ id, pub, mode, at });

describe('pickup games: the queue', () => {
  it('speaks quick1; 1v1 waits 20 s and 3v3 30 s before the bots fill', () => {
    expect(QUICK_FEATURES).toEqual(['quick1']);
    expect(QUICK_MODES.onevone).toEqual({ humans: 2, fillMs: 20_000 });
    expect(QUICK_MODES.threevthree).toEqual({ humans: 6, fillMs: 30_000 });
    expect(QUICK_MODES.adventure_br).toEqual({ humans: 6, fillMs: 30_000 });   // lane/br-online
  });
  it('1v1: two waiting are matched at once — the first runs the room (h…), the second is the rival seat (foe)', () => {
    const q = new QuickQueue();
    q.join(w('a')); q.join(w('b', 'onevone', T + 500));
    const [m] = q.tick(T + 600, rand);
    expect(m.room).toMatch(/^qm-/); expect(m.path).toBe('/play/onevone'); expect(m.bots).toBe(0);
    expect(m.seats[0].id).toBe('a'); expect(m.seats[0].seat).toMatch(/^h/);
    expect(m.seats[1]).toEqual({ id: 'b', seat: 'foe' });
    expect(q.size()).toBe(0);
  });
  it('3v3: under six wait for the fill time, then go with whoever is there (seats net1.., bots for the rest)', () => {
    const q = new QuickQueue();
    for (const [i, id] of ['a', 'b', 'c'].entries()) q.join(w(id, 'threevthree', T + i * 1000));
    expect(q.tick(T + 29_000, rand)).toEqual([]);
    expect(q.fillInMs('threevthree', T + 29_000)).toBe(1000);
    const [m] = q.tick(T + 30_000, rand);
    expect(m.seats.map((s) => s.seat?.replace(/^h.*/, 'h'))).toEqual(['h', 'net1', 'net2']);
    expect(m.bots).toBe(3);
  });
  it('3v3: six go at once, the seventh starts the next queue', () => {
    const q = new QuickQueue();
    for (let i = 0; i < 7; i++) q.join(w(`p${i}`, 'threevthree', T + i));
    const ms = q.tick(T + 10, rand);
    expect(ms).toHaveLength(1); expect(ms[0].seats).toHaveLength(6); expect(ms[0].bots).toBe(0);
    expect(q.size('threevthree')).toBe(1);
  });
  it('alone when the bots fill: no room — that player plays the bots on their own page', () => {
    const q = new QuickQueue();
    q.join(w('solo'));
    const [m] = q.tick(T + 20_000, rand);
    expect(m.room).toBe(''); expect(m.seats).toEqual([{ id: 'solo', seat: null }]); expect(m.bots).toBe(1);
  });
  it('one account queued twice: the newer search replaces the older (its socket is told)', () => {
    const q = new QuickQueue();
    expect(q.join(w('a1', 'onevone', T, 'same'))).toBeNull();
    expect(q.join(w('a2', 'threevthree', T + 5, 'same'))).toBe('a1');
    expect(q.size('onevone')).toBe(0); expect(q.size('threevthree')).toBe(1);
  });
  it('leaving, and a mode with no pickup game', () => {
    const q = new QuickQueue();
    q.join(w('a'));
    expect(q.leave('a')).toBe(true); expect(q.leave('a')).toBe(false);
    expect(q.join(w('k', 'karate'))).toBe('bad_mode');
    expect(q.join(w('x', 'nope'))).toBe('bad_mode');
  });
  it('modes never mix', () => {
    const q = new QuickQueue();
    q.join(w('a', 'onevone')); q.join(w('b', 'threevthree'));
    expect(q.tick(T + 100, rand)).toEqual([]);
  });
});
