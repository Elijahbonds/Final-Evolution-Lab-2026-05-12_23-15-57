// GROUP-SESSIONS (2026-12-26): the rotation, held for every group of 3 to 8 over 2 to 8 stations (property tests over a
// seeded dice roll: the same cases every run).
import { describe, expect, it } from 'vitest';
import { emptyRoster, join, joinAt, leave, markVisit, occupancy, present, seatOf, stationMates, stationOf, type Roster } from './rotation';
import { rng } from './sim';
import { MAX_ATHLETES } from './template';

function seated(_stations: number, n: number): Roster {
  let r = emptyRoster();
  for (let i = 0; i < n; i++) { const j = join(r, `a${i}`, 0); if (!j.ok) throw new Error('full'); r = j.roster; }
  return r;
}
const spread = (c: number[]) => Math.max(...c) - Math.min(...c);

describe('the rotation', () => {
  it('everyone there from the start visits EVERY station exactly once a round, for 3 to 8 athletes over 2 to 8 stations', () => {
    for (let stations = 2; stations <= 8; stations++) {
      for (let n = 3; n <= 8; n++) {
        const r = seated(stations, n);
        for (const rounds of [1, 2, 3]) {
          for (const s of r.seats) {
            const visited = Array.from({ length: stations * rounds }, (_, v) => stationOf(r, s.athleteId, v, stations)!);
            for (let st = 0; st < stations; st++) expect(visited.filter((x) => x === st)).toHaveLength(rounds);
          }
        }
      }
    }
  });

  it('the group is spread as evenly as it can be at every step: station head-counts differ by at most one', () => {
    for (let stations = 2; stations <= 8; stations++) {
      for (let n = 3; n <= 8; n++) {
        const r = seated(stations, n);
        for (let v = 0; v < stations * 2; v++) {
          const c = occupancy(r, v, stations);
          expect(c.reduce((a, b) => a + b, 0)).toBe(n);
          expect(spread(c)).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it('the order is fair: each station is somebody\'s first, and people start as far apart as the group allows', () => {
    const stations = 4;
    const r = seated(4, 8);
    expect(occupancy(r, 0, 4)).toEqual([2, 2, 2, 2]);
    expect(new Set(r.seats.slice(0, 4).map((s) => stationOf(r, s.athleteId, 0, stations))).size).toBe(4);
    // everyone moves ONE station along on every step, together
    for (const s of r.seats) for (let v = 0; v < 8; v++) expect(stationOf(r, s.athleteId, v + 1, stations)).toBe((stationOf(r, s.athleteId, v, stations)! + 1) % 4);
  });

  it('a LATE JOINER takes the next slot, moves nobody, and sees a different station on each of the next N steps', () => {
    const roll = rng(20261226);
    for (let trial = 0; trial < 300; trial++) {
      const stations = 2 + Math.floor(roll() * 7);
      const n = 3 + Math.floor(roll() * 5);            // 3 to 7, so there is room for one more
      const at = Math.floor(roll() * stations * 2);
      const before = seated(stations, n);
      const j = join(before, 'late', at);
      expect(j.ok).toBe(true);
      if (!j.ok) continue;
      // nobody who was there has moved
      for (const s of before.seats) for (let v = 0; v < stations * 2; v++) expect(stationOf(j.roster, s.athleteId, v, stations)).toBe(stationOf(before, s.athleteId, v, stations));
      // still as even as it can be
      for (let v = at; v < at + stations; v++) expect(spread(occupancy(j.roster, v, stations))).toBeLessThanOrEqual(1);
      // N steps in a row from where they came in: N different stations
      const visited = Array.from({ length: stations }, (_, k) => stationOf(j.roster, 'late', at + k, stations)!);
      expect(new Set(visited).size).toBe(stations);
      expect(j.seat.joinedVisit).toBe(at);
    }
  });

  it('a DROPOUT keeps their seat, moves nobody, and comes back to where the rotation has got to', () => {
    const roll = rng(7);
    for (let trial = 0; trial < 300; trial++) {
      const stations = 2 + Math.floor(roll() * 7);
      const n = 3 + Math.floor(roll() * 6);
      const r0 = seated(stations, n);
      const who = `a${Math.floor(roll() * n)}`;
      const slot = seatOf(r0, who)!.slot;
      const gone = leave(r0, who);
      expect(present(gone)).toHaveLength(n - 1);
      expect(seatOf(gone, who)!.here).toBe(false);
      for (const s of r0.seats) for (let v = 0; v < stations; v++) expect(stationOf(gone, s.athleteId, v, stations)).toBe(stationOf(r0, s.athleteId, v, stations));
      const back = join(gone, who, 5);
      expect(back.ok && back.rejoined).toBe(true);
      if (!back.ok) continue;
      expect(back.seat.slot).toBe(slot);
      expect(back.seat.joinedVisit).toBe(0);            // they were there from the start: coming back is not joining late
      expect(back.roster.seats).toHaveLength(n);
      expect(stationOf(back.roster, who, 5, stations)).toBe((slot + 5) % stations);
    }
  });

  it('any mix of joins, drops and returns: nobody is ever moved, seats never exceed eight, and no two people share a slot', () => {
    const roll = rng(99);
    for (let trial = 0; trial < 200; trial++) {
      const stations = 2 + Math.floor(roll() * 7);
      let r = emptyRoster();
      const slots = new Map<string, number>();
      let visit = 0;
      for (let step = 0; step < 40; step++) {
        const k = roll();
        if (k < 0.45) {
          const id = `p${Math.floor(roll() * 10)}`;
          const j = join(r, id, visit);
          if (!j.ok) { expect(r.seats.length).toBe(MAX_ATHLETES); expect(seatOf(r, id)).toBeNull(); continue; }
          r = j.roster;
          if (!slots.has(id)) slots.set(id, j.seat.slot);
        } else if (k < 0.7 && r.seats.length) {
          r = leave(r, r.seats[Math.floor(roll() * r.seats.length)].athleteId);
        } else { visit++; r = markVisit(r, visit); }
        expect(r.seats.length).toBeLessThanOrEqual(MAX_ATHLETES);
        for (const s of r.seats) expect(s.slot).toBe(slots.get(s.athleteId));
        expect(new Set(r.seats.map((x) => x.slot)).size).toBe(r.seats.length);
        expect(Math.max(-1, ...r.seats.map((x) => x.slot))).toBe(r.seats.length - 1);   // 0, 1, 2, … with no hole
        for (const s of r.seats) expect(stationOf(r, s.athleteId, visit, stations)).toBe((s.slot + visit) % stations);
      }
    }
  });

  it('a ninth athlete is refused; station mates are the people at your station', () => {
    const r = seated(4, 8);
    expect(join(r, 'ninth', 0)).toEqual({ ok: false, reason: 'full' });
    expect(stationMates(r, 'a0', 0, 4).sort()).toEqual(['a0', 'a4']);
    expect(stationMates(leave(r, 'a4'), 'a0', 3, 4)).toEqual(['a0']);
    expect(stationMates(r, 'nobody', 0, 4)).toEqual([]);
    expect(present(leave(r, 'a4'))).toHaveLength(7);
  });

  it('ONE set of seats works for blocks of different sizes: the same eight are spread evenly over 4 stations and over 3', () => {
    const r = seated(0, 8);
    for (let step = 0; step < 12; step++) {
      expect(spread(occupancy(r, step, 4))).toBe(0);
      expect(spread(occupancy(r, step, 3))).toBeLessThanOrEqual(1);
      expect(spread(occupancy(r, step, 5))).toBeLessThanOrEqual(1);
    }
  });

  it('joinAt puts a phone back in the slot it says it had, and falls back to the next free one for a slot that is taken or cannot be', () => {
    let r = emptyRoster();
    const a = joinAt(r, 'x', 3, 2); expect(a.ok && a.seat.slot).toBe(2); if (a.ok) r = a.roster;
    const b = joinAt(r, 'y', 3, 9); expect(b.ok && b.seat.slot).toBe(0);
    const d = joinAt(r, 'z', 3, 2); expect(d.ok && d.seat.slot).toBe(0);
    const c = joinAt(r, 'x', 4, 0); expect(c.ok && c.rejoined && c.seat.slot).toBe(2);
  });

  it('markVisit records who was there for a step, once', () => {
    let r = seated(4, 3);
    r = leave(r, 'a1');
    r = markVisit(markVisit(r, 1), 1);
    expect(seatOf(r, 'a0')!.seen).toEqual([0, 1]);
    expect(seatOf(r, 'a1')!.seen).toEqual([0]);
  });
});
