// five-on-five slice 1: the full-court rules, headless. Team 0 attacks the +z rim in the first half.
import { describe, it, expect } from 'vitest';
import {
  FullCourtGame, SHOT_CLOCK_SEC, SHOT_CLOCK_OFF_REBOUND_SEC, BACKCOURT_SEC, DEFAULT_CONFIG, DEFAULT_LENGTH, DEFAULT_TARGET,
  type Frame, type Whistle, type BallStatus,
} from './rules';
import { INBOUND_SEC } from './inbound';

const DT = 1 / 30;
const fr = (z: number, status: BallStatus = 'held', x = 0): Frame => ({ ball: { x, z }, status });
/** Run `sec` seconds of one frame; returns every whistle. */
function run(g: FullCourtGame, sec: number, f: Frame): Whistle[] {
  const out: Whistle[] = [];
  for (let t = 0; t < sec - 1e-9 && out.length === 0; t += DT) out.push(...g.tick(DT, f));
  return out;
}
/** A game with team 0 holding a live ball at world z (thrown in from the sideline). */
function live(z = -6, cfg = {}): FullCourtGame {
  const g = new FullCourtGame({ length: DEFAULT_TARGET, ...cfg });
  g.tipOff(0); g.readyInbound(); g.inboundTouched(0, { x: 0, z });
  return g;
}

describe('the numbers are the public rules\'', () => {
  it('24 / 14 / 8 / 5', () => {
    expect(SHOT_CLOCK_SEC).toBe(24); expect(SHOT_CLOCK_OFF_REBOUND_SEC).toBe(14); expect(BACKCOURT_SEC).toBe(8); expect(INBOUND_SEC).toBe(5);
    expect(DEFAULT_CONFIG).toMatchObject({ shotClockSec: 24, offReboundSec: 14, backcourtSec: 8, inboundSec: 5, firstBall: 0 });
  });
  it('the game length is config (undecided by the owner): quarters by default, a target game on request', () => {
    expect(DEFAULT_LENGTH).toEqual({ kind: 'clock', periods: 4, periodSec: 180, overtimeSec: 90 });
    expect(DEFAULT_TARGET).toEqual({ kind: 'target', target: 21, winBy: 2, cap: 25 });
    expect(new FullCourtGame().periods).toBe(4); expect(new FullCourtGame({ length: DEFAULT_TARGET }).periods).toBe(1);
  });
});

describe('possession: dead ball -> throw-in -> live', () => {
  it('starts dead with a throw-in at the centre line; nothing runs until it is touched in bounds', () => {
    const g = new FullCourtGame({ length: DEFAULT_TARGET });
    expect(g.state).toBe('dead');
    const spot = g.tipOff(0);
    expect(spot.line).toBe('side'); expect(spot.at.z).toBe(0); expect(g.offence).toBe(0); expect(g.possessions).toEqual([1, 0]);
    expect(g.tick(1, fr(0))).toEqual([]); expect(g.shotClock).toBe(24);
    g.readyInbound(); expect(g.state).toBe('inbound');
    g.inboundTouched(0, { x: 5, z: -1 });
    expect(g.state).toBe('live'); expect(g.spot).toBeNull(); expect(g.liveStart).toBe(false);
  });
  it('five seconds to release the throw-in, or the other team gets it at the same spot', () => {
    const g = new FullCourtGame({ length: DEFAULT_TARGET });
    const spot = g.tipOff(0); g.readyInbound();
    expect(run(g, 4.9, fr(0))).toEqual([]);
    const [w] = run(g, 0.3, fr(0));
    expect(w).toMatchObject({ t: 'violation', kind: 'five_seconds_inbound', by: 0, ballTo: 1 });
    expect(w.t === 'violation' && w.spot.at).toEqual(spot.at);
    expect(g.offence).toBe(1); expect(g.state).toBe('dead'); expect(g.possessions).toEqual([1, 1]);
  });
  it('a throw-in stolen by the defence is a live change of possession', () => {
    const g = new FullCourtGame({ length: DEFAULT_TARGET });
    g.tipOff(0); g.readyInbound(); g.inboundTouched(1, { x: 0, z: 1 });
    expect(g.offence).toBe(1); expect(g.state).toBe('live'); expect(g.liveStart).toBe(true); expect(g.shotClock).toBe(24);
  });
});

describe('eight seconds and over-and-back', () => {
  it('eight seconds in the backcourt is a violation; the other team throws in near the spot', () => {
    const g = live(-6);
    expect(run(g, 7.9, fr(-6))).toEqual([]);
    const [w] = run(g, 0.3, fr(-2, 'held', 3));
    expect(w).toMatchObject({ t: 'violation', kind: 'eight_seconds', by: 0, ballTo: 1 });
    expect(w.t === 'violation' && w.spot.at).toEqual({ x: 7.5, z: -2 });
  });
  it('a pass in the air over the line still counts until it is HELD in the frontcourt; the centre line is backcourt', () => {
    const g = live(-6);
    run(g, 5, fr(-6));
    run(g, 1, fr(2, 'pass')); expect(g.frontcourtEstablished).toBe(false); expect(g.backcourtSec).toBeCloseTo(6, 1);
    run(g, 0.5, fr(0)); expect(g.frontcourtEstablished).toBe(false);
    run(g, 0.1, fr(0.5)); expect(g.frontcourtEstablished).toBe(true); expect(g.backcourtSec).toBe(0);
    expect(run(g, 10, fr(6))).toEqual([]);   // no eight-second count in the frontcourt
  });
  it('over and back: brought over, then held in the backcourt', () => {
    const g = live(-6);
    run(g, 2, fr(4));
    expect(run(g, 0.5, fr(-1, 'pass'))).toEqual([]);   // in the air is not yet a violation
    const [w] = run(g, 0.2, fr(-1));
    expect(w).toMatchObject({ t: 'violation', kind: 'backcourt', by: 0, ballTo: 1 });
  });
  it('not over-and-back when a defender knocked it back; the eight seconds start again', () => {
    const g = live(-6);
    run(g, 2, fr(4)); g.deflectedByDefence();
    expect(run(g, 7.5, fr(-3))).toEqual([]);
    expect(run(g, 1, fr(-3))[0]).toMatchObject({ kind: 'eight_seconds' });
  });
  it('a throw-in caught in the frontcourt is already over', () => {
    const g = new FullCourtGame({ length: DEFAULT_TARGET });
    g.tipOff(0); g.readyInbound(); g.inboundTouched(0, { x: 5, z: 2 });
    expect(g.frontcourtEstablished).toBe(true);
    expect(run(g, 0.2, fr(-1))[0]).toMatchObject({ kind: 'backcourt' });
  });
  it('team 1 attacks the other way', () => {
    const g = new FullCourtGame({ length: DEFAULT_TARGET, firstBall: 1 });
    g.tipOff(1); g.readyInbound(); g.inboundTouched(1, { x: 0, z: 6 });
    expect(g.attackEndOf(1)).toBe(0); expect(g.frontcourtEstablished).toBe(false);
    run(g, 1, fr(-3)); expect(g.frontcourtEstablished).toBe(true);
    expect(run(g, 0.2, fr(2))[0]).toMatchObject({ kind: 'backcourt', by: 1, ballTo: 0 });
  });
});

describe('the shot clock', () => {
  it('24 seconds of control without a shot that hits the rim', () => {
    const g = live(6);
    expect(run(g, 23.9, fr(6))).toEqual([]);
    expect(run(g, 0.3, fr(6))[0]).toMatchObject({ t: 'violation', kind: 'shot_clock', by: 0, ballTo: 1 });
    expect(g.shotClock).toBe(24);   // the new possession's
  });
  it('a shot in the air beats the horn; off the rim to the OFFENCE it is 14, to the defence 24 and a live change', () => {
    const g = live(6);
    run(g, 23.8, fr(6)); g.shotReleased();
    expect(run(g, 0.6, fr(10, 'shot'))).toEqual([]);   // the clock has run out under the shot: no whistle yet
    g.rimTouch();
    expect(g.rebound(0)).toEqual([]); expect(g.shotClock).toBe(14); expect(g.offence).toBe(0); expect(g.possessions).toEqual([1, 0]);
    g.shotReleased(); run(g, 0.5, fr(10, 'shot')); g.rimTouch();
    expect(g.rebound(1)).toEqual([]); expect(g.offence).toBe(1); expect(g.shotClock).toBe(24); expect(g.liveStart).toBe(true); expect(g.possessions).toEqual([1, 1]);
  });
  it('an air ball the offence recovers keeps the same clock; if it ran out under the shot that is the violation', () => {
    const g = live(6);
    run(g, 10, fr(6)); g.shotReleased(); run(g, 1, fr(10, 'shot'));
    expect(g.rebound(0)).toEqual([]); expect(g.shotClock).toBeCloseTo(13, 1);
    const h = live(6);
    run(h, 23.8, fr(6)); h.shotReleased(); run(h, 0.6, fr(10, 'shot'));
    expect(h.rebound(0, { x: 2, z: 11 })[0]).toMatchObject({ kind: 'shot_clock', by: 0 });
  });
  it('a steal gives the other team a fresh 24 and a fresh eight seconds', () => {
    const g = live(6);
    run(g, 9, fr(6)); g.turnover(1);
    expect(g.offence).toBe(1); expect(g.shotClock).toBe(24); expect(g.backcourtSec).toBe(0); expect(g.frontcourtEstablished).toBe(false); expect(g.liveStart).toBe(true);
  });
});

describe('out of bounds', () => {
  it('the handler on or over a line: the other team throws in at the nearest point', () => {
    const g = live(6);
    const [w] = g.tick(DT, fr(6, 'held', 7.5));
    expect(w).toMatchObject({ t: 'violation', kind: 'out_of_bounds', by: 0, ballTo: 1 });
    expect(w.t === 'violation' && w.spot.at).toEqual({ x: 7.5, z: 6 });
    expect(g.state).toBe('dead'); expect(g.offence).toBe(1);
  });
  it('a pass thrown away goes to the other team', () => {
    const g = live(6);
    expect(g.tick(DT, fr(14.2, 'pass', 3))[0]).toMatchObject({ kind: 'out_of_bounds', by: 0 });
  });
  it('knocked out by the DEFENCE: the offence keeps it, with at least 14 in the frontcourt and what was left in the backcourt', () => {
    const g = live(6);
    run(g, 2, fr(6)); run(g, 16, fr(6));   // 6 left
    const [w] = g.outOfBounds(1, { x: 7.6, z: 9 });
    expect(w).toMatchObject({ t: 'violation', kind: 'out_of_bounds', by: 1, ballTo: 0 });
    expect(g.offence).toBe(0); expect(g.shotClock).toBe(14); expect(g.state).toBe('dead'); expect(g.possessions).toEqual([1, 0]);
    const h = live(-6);
    run(h, 3, fr(-6));
    h.outOfBounds(1, { x: 7.6, z: -6 });
    expect(h.shotClock).toBeCloseTo(21, 1); expect(h.backcourtSec).toBeCloseTo(3, 1);
  });
});

describe('scoring and the game', () => {
  it('a make: points, then the other team throws in from behind that end line', () => {
    const g = live(6);
    g.shotReleased();
    const [w] = g.made(3, -1);
    expect(w).toMatchObject({ t: 'made', by: 0, points: 3, ballTo: 1 });
    expect(w.t === 'made' && w.spot).toMatchObject({ line: 'end', at: { x: -2.5, z: 14 } });
    expect(g.score).toEqual([3, 0]); expect(g.offence).toBe(1); expect(g.state).toBe('dead'); expect(g.shotClock).toBe(24);
  });
  it('a target game: first to the target, win by two, with a cap', () => {
    const g = live(6, { length: { kind: 'target', target: 5, winBy: 2, cap: 7 } });
    const give = (team: 0 | 1, pts: number) => {
      if (g.offence !== team) g.turnover(team);
      if (g.state !== 'live') { g.readyInbound(); g.inboundTouched(team, { x: 0, z: 0 }); }
      return g.made(pts);
    };
    give(0, 2); give(1, 2); give(0, 2); give(1, 2);
    expect(give(0, 1).some((w) => w.t === 'game_over')).toBe(false);   // 5-4: not by two
    expect(give(1, 2).some((w) => w.t === 'game_over')).toBe(false);   // 5-6
    const end = give(1, 1);                                              // 5-7: the cap
    expect(end.at(-1)).toEqual({ t: 'game_over', winner: 1 }); expect(g.over).toBe(true);
    expect(g.tick(1, fr(0))).toEqual([]); expect(g.made(2)).toEqual([]);
  });
  it('a clock game: the period ends on the horn, the teams change ends at half time, a tie goes to overtime', () => {
    const g = new FullCourtGame({ length: { kind: 'clock', periods: 2, periodSec: 10, overtimeSec: 5 } });
    g.tipOff(0); g.readyInbound(); g.inboundTouched(0, { x: 0, z: 2 });
    expect(g.attackEndOf(0)).toBe(1);
    run(g, 4, fr(6)); g.shotReleased(); g.made(2);                                   // 2-0, 6 s left
    expect(g.periodLeft).toBeCloseTo(6, 1);
    g.readyInbound(); run(g, 3, fr(13)); expect(g.periodLeft).toBeCloseTo(6, 1);     // the clock is stopped on a dead ball
    g.inboundTouched(1, { x: 0, z: 12 });
    const ws = run(g, 7, fr(8));
    expect(ws[0]).toEqual({ t: 'period_end', period: 1 }); expect(g.period).toBe(2); expect(g.periodLeft).toBe(10); expect(g.state).toBe('dead');
    expect(g.attackEndOf(0)).toBe(0); expect(g.offence).toBe(1);                     // the other team starts the second half
    g.readyInbound(); g.inboundTouched(1, { x: 0, z: 2 });                           // team 1 now attacks +z
    run(g, 2, fr(6)); g.shotReleased(); g.made(2);                                   // 2-2
    g.readyInbound(); g.inboundTouched(0, { x: 0, z: 12 });
    const ws2 = run(g, 9, fr(8));
    expect(ws2.map((w) => w.t)).toEqual(['period_end']); expect(g.over).toBe(false); expect(g.period).toBe(3); expect(g.periodLeft).toBe(5);
    expect(g.attackEndOf(0)).toBe(0);                                                // overtime keeps the second half's ends
    g.readyInbound(); g.inboundTouched(g.offence, { x: 0, z: g.offence === 0 ? -2 : 2 });
    g.shotReleased(); g.made(3);
    g.readyInbound(); g.inboundTouched(g.offence, { x: 0, z: 0 });
    const ws3 = run(g, 6, fr(0.0));
    expect(ws3.map((w) => w.t)).toEqual(['period_end', 'game_over']); expect(g.over).toBe(true);
  });
  it('the horn waits for a shot in the air: a make at the buzzer counts', () => {
    const g = new FullCourtGame({ length: { kind: 'clock', periods: 2, periodSec: 3, overtimeSec: 5 } });
    g.tipOff(0); g.readyInbound(); g.inboundTouched(0, { x: 0, z: 6 });
    run(g, 2.9, fr(6)); g.shotReleased();
    expect(run(g, 0.5, fr(10, 'shot'))).toEqual([]); expect(g.periodLeft).toBe(0);
    const ws = g.made(2);
    expect(ws.map((w) => w.t)).toEqual(['made', 'period_end']); expect(g.score).toEqual([2, 0]); expect(g.period).toBe(2);
  });
  it('the free-throw hook stops play and restarts it', () => {
    const g = live(6);
    g.freeThrows(); expect(g.state).toBe('freeThrows'); expect(g.tick(30, fr(6))).toEqual([]);
    expect(g.freeThrowsDone(0, 2, 1)).toEqual([]); expect(g.score).toEqual([2, 0]); expect(g.offence).toBe(1); expect(g.state).toBe('dead');
  });
});
