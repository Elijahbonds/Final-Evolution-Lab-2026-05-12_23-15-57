// five-on-five slice 1: seats for N a side. The existing 1v1 and 3v3 layouts are held to their bytes; 5v5 adds ten seats.
import { describe, it, expect } from 'vitest';
import { SEAT_LAYOUTS, teamLayout, seatCount, canonicalOf, localCanonical, peerFor, peerForLocal, localKeyAt } from '../../lib/net/seats';
import { ONLINE_MODES, FIVE_ONLINE_MODE, FIVE_MODE_ID, FIVE_HUMANS } from '../../server/netd/src/partyRules';

describe('the existing layouts are unchanged, byte for byte', () => {
  it('1v1 and 3v3 serialise exactly as they did before this slice (the literals at d52785a1)', () => {
    expect(JSON.stringify(SEAT_LAYOUTS.onevone)).toBe('{"keys":["me","foe"],"teams":[0,1],"seats":{"foe":1}}');
    expect(JSON.stringify(SEAT_LAYOUTS.threevthree)).toBe('{"keys":["me","mate0","mate1","foe0","foe1","foe2"],"teams":[0,0,0,1,1,1],"seats":{"net1":3,"net2":1,"net3":4,"net4":2,"net5":5}}');
    expect(Object.keys(SEAT_LAYOUTS)).toEqual(['onevone', 'threevthree', 'fivevfive']);
    expect([seatCount('onevone'), seatCount('threevthree'), seatCount('fivevfive'), seatCount('nope')]).toEqual([2, 6, 10, 0]);
  });
  it('the N-a-side rule at N = 3 IS the 3v3 layout, key order included', () => {
    expect(JSON.stringify(teamLayout(3))).toBe(JSON.stringify(SEAT_LAYOUTS.threevthree));
  });
  it('every 1v1 and 3v3 answer the pages rely on is what it was', () => {
    expect(localCanonical('onevone', 'h9')).toEqual([0, 1]); expect(localCanonical('onevone', 'foe')).toEqual([1, 0]);
    expect(localCanonical('threevthree', 'net1')).toEqual([3, 4, 5, 0, 1, 2]); expect(localCanonical('threevthree', 'net4')).toEqual([2, 0, 1, 3, 4, 5]);
    expect(['net1', 'net2', 'net3', 'net4', 'net5'].map((p) => canonicalOf('threevthree', p))).toEqual([3, 1, 4, 2, 5]);
    expect(canonicalOf('threevthree', 'net6')).toBeNull(); expect(canonicalOf('onevone', 'net1')).toBeNull();   // no 5v5 seat leaks into them
    expect(peerForLocal('threevthree', 'h9', 'foe0', ['h9', 'net1', 'net2'])).toBe('net1');
    expect(localKeyAt('threevthree', 5)).toBe('foe2'); expect(localKeyAt('threevthree', 6)).toBeNull();
  });
});

describe('5v5: ten seats', () => {
  const L = SEAT_LAYOUTS.fivevfive;
  it('[me, four mates, five rivals]; the seats after the host alternate teams, rival first', () => {
    expect(L.keys).toEqual(['me', 'mate0', 'mate1', 'mate2', 'mate3', 'foe0', 'foe1', 'foe2', 'foe3', 'foe4']);
    expect(L.teams).toEqual([0, 0, 0, 0, 0, 1, 1, 1, 1, 1]);
    expect(L.seats).toEqual({ net1: 5, net2: 1, net3: 6, net4: 2, net5: 7, net6: 3, net7: 8, net8: 4, net9: 9 });
    const team = (p: string) => (p === 'h1' ? 0 : L.teams[canonicalOf(FIVE_MODE_ID, p)!]);
    expect(['h1', 'net1', 'net2', 'net3', 'net4', 'net5', 'net6', 'net7', 'net8', 'net9'].map(team)).toEqual([0, 1, 0, 1, 0, 1, 0, 1, 0, 1]);
    // so 2 humans are on opposite sides, 4 are two a side, … 10 are five a side: every seat a different body
    expect(new Set(Object.values(L.seats)).size).toBe(9); expect(Object.values(L.seats)).not.toContain(0);
  });
  it('names every seat netd would hand out (FIVE_ONLINE_MODE seatIds), and netd seats as many as the layout holds', () => {
    expect(FIVE_ONLINE_MODE.seatIds).toEqual(Object.keys(L.seats));
    expect(FIVE_ONLINE_MODE.humans).toBe(L.keys.length); expect(FIVE_HUMANS).toBe(10);
    expect(FIVE_ONLINE_MODE.seatIds![0]).toBe(FIVE_ONLINE_MODE.guestPeer);
    for (const id of FIVE_ONLINE_MODE.seatIds!) expect(canonicalOf(FIVE_MODE_ID, id), id).not.toBeNull();
  });
  it('is NOT in the list every client menu is drawn from', () => {
    expect(ONLINE_MODES.map((m) => m.id)).toEqual(['onevone', 'threevthree', 'karate', 'adventure_br']);
  });
  it('each page lays the ten out from its own seat: [my body, my four, their five]', () => {
    expect(localCanonical(FIVE_MODE_ID, 'h1')).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(localCanonical(FIVE_MODE_ID, 'net1')).toEqual([5, 6, 7, 8, 9, 0, 1, 2, 3, 4]);
    expect(localCanonical(FIVE_MODE_ID, 'net8')).toEqual([4, 0, 1, 2, 3, 5, 6, 7, 8, 9]);
    expect(localCanonical(FIVE_MODE_ID, 'w7')).toEqual(localCanonical(FIVE_MODE_ID, 'h1'));   // a watcher sees the host's layout
    for (const self of ['h1', 'net1', 'net2', 'net3', 'net4', 'net5', 'net6', 'net7', 'net8', 'net9']) {
      const c = localCanonical(FIVE_MODE_ID, self);
      expect([...c].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
      const mine = L.teams[c[0]];
      expect(c.slice(0, 5).every((x) => L.teams[x] === mine)).toBe(true); expect(c.slice(5).every((x) => L.teams[x] !== mine)).toBe(true);
    }
  });
  it('a page finds the human on each body, and the AI where nobody sits', () => {
    const present = ['h1', 'net1', 'net2', 'net3'];
    expect(peerFor(FIVE_MODE_ID, 5, present)).toBe('net1'); expect(peerFor(FIVE_MODE_ID, 9, present)).toBeNull();
    expect(peerForLocal(FIVE_MODE_ID, 'h1', 'foe0', present)).toBe('net1'); expect(peerForLocal(FIVE_MODE_ID, 'h1', 'mate0', present)).toBe('net2');
    expect(peerForLocal(FIVE_MODE_ID, 'h1', 'foe4', present)).toBeNull();                         // an AI seat
    expect(peerForLocal(FIVE_MODE_ID, 'net1', 'foe0', present)).toBe('h1'); expect(peerForLocal(FIVE_MODE_ID, 'net1', 'mate0', present)).toBe('net3');
    expect(peerForLocal(FIVE_MODE_ID, 'net1', 'me', present)).toBeNull();                         // my own body is not a remote one
  });
  it('the rule holds for any size: 1 a side is two bodies, opposite teams', () => {
    expect(teamLayout(1)).toEqual({ keys: ['me', 'foe0'], teams: [0, 1], seats: { net1: 1 } });
    expect(teamLayout(2).seats).toEqual({ net1: 2, net2: 1, net3: 3 });
  });
});
