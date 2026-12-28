// GROUP-SESSIONS (2026-12-26): one clock for the group, and it survives drops on either side (property tests over a
// seeded dice roll).
import { describe, expect, it } from 'vitest';
import { elapsedAt, FollowerClock, IDLE_CLOCK, pauseClock, readopt, seekClock, startClock, type ClockState } from './clock';
import { rng } from './sim';

describe('the coach\'s clock', () => {
  it('starts, pauses, resumes and seeks, each as a new epoch; elapsed never runs backwards while running', () => {
    let c = startClock(IDLE_CLOCK, 1000);
    expect(c).toEqual({ epoch: 1, running: true, elapsedMs: 0, atMs: 1000 });
    expect(elapsedAt(c, 4000)).toBe(3000);
    expect(elapsedAt(c, 500)).toBe(0);          // a clock read before its own stamp: not negative
    expect(startClock(c, 5000)).toBe(c);        // starting a running clock changes nothing
    c = pauseClock(c, 4000);
    expect([c.epoch, c.running, elapsedAt(c, 99_000)]).toEqual([2, false, 3000]);
    expect(pauseClock(c, 5000)).toBe(c);
    c = startClock(c, 10_000);
    expect([c.epoch, elapsedAt(c, 11_000)]).toEqual([3, 4000]);
    c = seekClock(c, 60_000, 12_000);
    expect([c.epoch, c.running, elapsedAt(c, 12_500)]).toEqual([4, true, 60_500]);
  });
});

/** One phone and one coach on clocks `offset` apart, with a jittered link. Returns the worst error after syncing. */
function follow(seed: number): { worst: number; bound: number } {
  const roll = rng(seed);
  const offset = (roll() - 0.5) * 2 * 3_600_000;        // the phone's clock is up to an hour off the coach's
  const base = 20 + roll() * 180, jitter = roll() * 120; // one-way travel time: 20 to 200 ms, plus up to 120 ms of jitter
  const lat = () => base + roll() * jitter;
  const f = new FollowerClock();
  let coach: ClockState = startClock(IDLE_CLOCK, 5_000);
  // eight pings, as a phone sends in its first 16 seconds
  let t = 5_000;                                          // the coach's clock
  let tightest = Infinity;
  for (let i = 0; i < 8; i++) {
    const up = lat(), down = lat();
    const a = t - offset;                                 // the phone's clock when it sends
    const b = t + up;                                     // the coach's clock when it answers
    f.pong(a, b, t + up + down - offset);
    tightest = Math.min(tightest, up + down);
    t += 2000;
  }
  f.apply(coach);
  let worst = 0;
  const check = (coachNow: number) => { worst = Math.max(worst, Math.abs(f.elapsed(coachNow - offset) - elapsedAt(coach, coachNow))); };
  check(t); check(t + 60_000);
  coach = pauseClock(coach, t + 61_000); f.apply(coach); check(t + 90_000);
  coach = startClock(coach, t + 95_000); f.apply(coach); check(t + 200_000);
  coach = seekClock(coach, 1_234_000, t + 201_000); f.apply(coach); check(t + 300_000);
  // NTP's bound: the offset is wrong by at most half the tightest round trip
  return { worst, bound: tightest / 2 };
}

describe('a phone following it', () => {
  it('is on the coach\'s second whatever its own clock says: off by no more than half the tightest round trip, over 500 links', () => {
    let worstOfAll = 0;
    for (let seed = 1; seed <= 500; seed++) {
      const { worst, bound } = follow(seed);
      expect(worst).toBeLessThanOrEqual(bound + 1e-6);
      worstOfAll = Math.max(worstOfAll, worst);
    }
    expect(worstOfAll).toBeLessThan(160);   // (200 + 120) / 2: the worst link modelled
  });

  it('clocks that arrive out of order cannot put it back: the newest epoch wins, in any order of delivery', () => {
    const roll = rng(42);
    for (let trial = 0; trial < 200; trial++) {
      const states: ClockState[] = [];
      let c = IDLE_CLOCK, t = 0;
      for (let i = 0; i < 6; i++) {
        t += 1000 + roll() * 5000;
        c = i % 3 === 1 ? pauseClock(c, t) : i % 3 === 2 ? seekClock(c, roll() * 600_000, t) : startClock(c, t);
        states.push(c);
      }
      const newest = states.reduce((a, b) => (b.epoch > a.epoch ? b : a));
      const shuffled = [...states].sort(() => roll() - 0.5);
      const f = new FollowerClock();
      f.pong(0, 0, 0);
      for (const s of shuffled) f.apply(s);
      expect(f.epoch).toBe(newest.epoch);
      expect(f.elapsed(t + 500)).toBe(elapsedAt(newest, t + 500));
    }
  });

  it('an ATHLETE who drops and comes back with a fresh page is on the right second after one clock message and one ping', () => {
    const coach = startClock(IDLE_CLOCK, 1_000);
    const offset = -7_777_000;
    const f = new FollowerClock();                 // a fresh page: it knows nothing
    expect(f.synced).toBe(false);
    f.apply(coach);
    f.pong(300_000 - offset, 300_030, 300_060 - offset);   // sent at coach time 300 000, 30 ms each way
    expect(f.synced).toBe(true);
    expect(Math.abs(f.elapsed(400_000 - offset) - elapsedAt(coach, 400_000))).toBeLessThan(1);
  });

  it('keeps running with the coach gone: no message for ten minutes and it is still on the coach\'s second', () => {
    const coach = startClock(IDLE_CLOCK, 0);
    const f = new FollowerClock();
    f.pong(1000, 1040, 1080); f.apply(coach);
    expect(f.elapsed(601_080) - elapsedAt(coach, 601_080)).toBe(0);
  });
});

describe('a coach who comes back with nothing', () => {
  it('carries on from the phones\' answers: the newest epoch, its middle answer, as a NEW epoch every phone takes', () => {
    const c = readopt([
      { epoch: 3, running: true, elapsedNowMs: 400_050 },
      { epoch: 3, running: true, elapsedNowMs: 400_010 },
      { epoch: 3, running: true, elapsedNowMs: 999_999 },   // one phone with a wild clock cannot drag it
      { epoch: 2, running: false, elapsedNowMs: 100 },      // an old epoch is ignored
    ], 50_000);
    expect(c).toEqual({ epoch: 4, running: true, elapsedMs: 400_050, atMs: 50_000 });
    const f = new FollowerClock();
    f.apply({ epoch: 3, running: true, elapsedMs: 0, atMs: 0 });
    expect(f.apply(c!)).toBe(true);
  });

  it('with no answers, or only phones that never had a clock, there is nothing to carry on from', () => {
    expect(readopt([], 1)).toBeNull();
    expect(readopt([{ epoch: 0, running: false, elapsedNowMs: 0 }], 1)).toBeNull();
  });

  it('over 300 groups on jittered links, the readopted clock is within a message\'s travel time plus a sync error of where the session really is', () => {
    const roll = rng(5);
    for (let trial = 0; trial < 300; trial++) {
      const truth = roll() * 1_200_000;                 // where the session really is when the coach asks (coach time 0)
      const n = 3 + Math.floor(roll() * 6);
      const maxLat = 250;
      // each phone's idea of now is off by its sync error (at most maxLat / 2); its answer takes up to maxLat to arrive
      const echoes = Array.from({ length: n }, () => {
        const syncErr = (roll() - 0.5) * maxLat;
        return { epoch: 5, running: true, elapsedNowMs: truth + syncErr, heardAtMs: roll() * maxLat };
      });
      const decideAt = 1500;                            // the coach waits REJOIN_COLLECT_MS, then decides
      const c = readopt(echoes, decideAt)!;
      expect(c.epoch).toBe(6);
      expect(Math.abs(elapsedAt(c, decideAt) - (truth + decideAt))).toBeLessThanOrEqual(maxLat * 1.5 + 1e-6);
    }
  });

  it('a paused session is readopted paused, at the time it was paused', () => {
    const c = readopt([{ epoch: 2, running: false, elapsedNowMs: 90_000, heardAtMs: 10 }, { epoch: 2, running: false, elapsedNowMs: 90_000, heardAtMs: 400 }], 1500)!;
    expect([c.running, c.elapsedMs, elapsedAt(c, 99_999)]).toEqual([false, 90_000, 90_000]);
  });
});
