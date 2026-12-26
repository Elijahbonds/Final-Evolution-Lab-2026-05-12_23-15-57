// five-on-five foundations (owner 2026-12-25): "Fouls with free throws and a bonus" — shooting fouls go to the line, from the fifth
// team foul in a quarter every foul does, six fouls and the seat is an AI's — and "Four 5-minute quarters". The count (./fouls) and
// the free throws as a ball state (./rules), headless. Team 0 attacks the +z rim in the first half.
import { describe, it, expect } from 'vitest';
import { Vector3 } from '@babylonjs/core';
import {
  FOUL_OUT_AT, BONUS_FROM_TEAM_FOUL, BONUS_SHOTS, FoulBook, foulKindOf, freeThrowsAwarded, shootingFoulRule, freeThrowLineUp,
} from './fouls';
import { FullCourtGame, REC_LENGTH, REC_OVERTIME_SEC, DEFAULT_CONFIG, DEFAULT_TARGET, SHOT_CLOCK_SEC, SHOT_CLOCK_OFF_REBOUND_SEC, type Frame, type Whistle, type BallStatus } from './rules';
import { FULL_COURT, BASELINE_LOCAL_Z, RIM_LOCAL, inLane } from './court';
import { rule, shotFoul } from '../../core/Ref';
import { freeThrowsFor, FREE_THROW_POINTS, FREE_THROW_M } from '../../core/FreeThrows';
import { isThree } from '../../core/BasketballCore';
import { RIM_HEIGHT_M } from '../../core/courtDims';

const DT = 1 / 30;
const fr = (z: number, status: BallStatus = 'held', x = 0): Frame => ({ ball: { x, z }, status });
function run(g: FullCourtGame, sec: number, f: Frame): Whistle[] {
  const out: Whistle[] = [];
  for (let t = 0; t < sec - 1e-9 && out.length === 0; t += DT) out.push(...g.tick(DT, f));
  return out;
}
/** Team 0 holding a live ball at world z, in a game on the clock unless told otherwise. */
function live(z = 6, cfg = {}): FullCourtGame {
  const g = new FullCourtGame(cfg);
  g.tipOff(0); g.readyInbound(); g.inboundTouched(0, { x: 0, z });
  return g;
}
const AT = { x: 1, z: 8 };
/** Put the ball back in team `t`'s hands in its frontcourt after a dead ball. */
const again = (g: FullCourtGame) => { g.readyInbound(); g.inboundTouched(g.offence, { x: 0, z: g.attackEndOf(g.offence) === 1 ? 6 : -6 }); };

describe('the game is four 5-minute quarters (owner 2026-12-25)', () => {
  it('REC_LENGTH is the default; the overtime is 2 minutes 30 seconds (owner 2026-12-26); the target game is still there to ask for', () => {
    expect(REC_LENGTH).toEqual({ kind: 'clock', periods: 4, periodSec: 300, overtimeSec: 150 });
    expect(REC_OVERTIME_SEC).toBe(150); expect(REC_LENGTH.kind === 'clock' && REC_LENGTH.overtimeSec).toBe(REC_OVERTIME_SEC);
    expect(DEFAULT_CONFIG.length).toBe(REC_LENGTH);
    const g = new FullCourtGame();
    expect(g.periods).toBe(4); expect(g.periodLeft).toBe(300);
    expect(new FullCourtGame({ length: DEFAULT_TARGET }).periodLeft).toBe(Infinity);
  });
  it('twenty minutes of live ball is a game; level after four quarters, it plays 150 s more', () => {
    /** Hold the ball until the game or `untilPeriod` ends, throwing it back in after each whistle (the shot clock's, mostly). */
    const play = (g: FullCourtGame, untilPeriod: number) => {
      for (let guard = 0; guard < 400 && !g.over && g.period <= untilPeriod; guard++) {
        if (g.state === 'dead') again(g);
        run(g, 30, fr(g.attackEndOf(g.offence) === 1 ? 6 : -6));
      }
    };
    const g = live(6);
    g.shotReleased(); g.made(2);                                              // someone leads
    play(g, 4);
    expect(g.over).toBe(true); expect(g.period).toBe(4);
    expect(g.elapsed).toBeGreaterThan(1200 - 0.1); expect(g.elapsed).toBeLessThan(1200 + 0.1);
    const tie = live(6);
    play(tie, 4);
    expect(tie.over).toBe(false); expect(tie.period).toBe(5); expect(tie.periodLeft).toBe(150); expect(tie.score).toEqual([0, 0]);
  });
});

describe('what a foul is worth', () => {
  it('reuses the handbook and the line: two shots, three on a three, one on an and-one, one point each', () => {
    expect(shootingFoulRule(false)).toBe(shotFoul(false)); expect(shootingFoulRule(true)).toBe('and_one');
    expect(freeThrowsAwarded('shooting_foul', false, 1)).toBe(rule('shooting_foul').shots); expect(freeThrowsAwarded('shooting_foul', false, 1)).toBe(2);
    expect(freeThrowsAwarded('shooting_foul', true, 1)).toBe(freeThrowsFor({ id: 'shooting_foul', shots: 2 }, true)); expect(freeThrowsAwarded('shooting_foul', true, 1)).toBe(3);
    expect(freeThrowsAwarded('and_one', false, 1)).toBe(1); expect(freeThrowsAwarded('and_one', true, 1)).toBe(1);
    expect(FREE_THROW_POINTS).toBe(1);
  });
  it('the bonus: a foul away from a shot is the ball for the first four of a quarter, two shots from the fifth', () => {
    expect(BONUS_FROM_TEAM_FOUL).toBe(5); expect(BONUS_SHOTS).toBe(2);
    for (const id of ['reach_in', 'blocking_foul'] as const) {
      expect([1, 2, 3, 4].map((n) => freeThrowsAwarded(id, false, n))).toEqual([0, 0, 0, 0]);
      expect([5, 6, 9].map((n) => freeThrowsAwarded(id, false, n))).toEqual([2, 2, 2]);
    }
  });
  it('a charge is never shots, bonus or not; a rule that is not a foul is worth nothing', () => {
    expect([1, 5, 12].map((n) => freeThrowsAwarded('charge', false, n))).toEqual([0, 0, 0]);
    expect(foulKindOf('charge')).toBe('offensive'); expect(foulKindOf('reach_in')).toBe('defensive'); expect(foulKindOf('and_one')).toBe('shooting');
    expect(foulKindOf('out_of_bounds')).toBeNull(); expect(freeThrowsAwarded('shot_clock', false, 9)).toBe(0);
  });
});

describe('the count', () => {
  it('personal fouls by seat and team fouls by quarter; the fifth team foul is the bonus', () => {
    const b = new FoulBook();
    const r = [0, 1, 2, 3].map((seat) => b.record({ by: 1, seat, on: 0, rule: 'reach_in' })!);
    expect(r.map((x) => [x.personal, x.teamFouls, x.shots, x.bonus])).toEqual([[1, 1, 0, false], [1, 2, 0, false], [1, 3, 0, false], [1, 4, 0, false]]);
    expect(b.inBonus(1)).toBe(true); expect(b.inBonus(0)).toBe(false);
    expect(b.record({ by: 1, seat: 0, on: 2, rule: 'blocking_foul' })).toMatchObject({ personal: 2, teamFouls: 5, shots: 2, bonus: true, fouledOut: false });
    expect(b.record({ by: 0, seat: 4, on: 2, rule: 'reach_in' })).toMatchObject({ personal: 1, teamFouls: 1, shots: 0 });   // the other team's own count
    expect(b.record({ by: 1, seat: 1, on: 2, rule: 'shooting_foul', shot: { made: false, three: true } })).toMatchObject({ teamFouls: 6, shots: 3, bonus: false });
    expect(b.record({ by: 1, seat: 1, on: 2, rule: 'out_of_bounds' })).toBeNull(); expect(b.team).toEqual([1, 6]);
  });
  it('a new quarter clears the team fouls and keeps the personal ones; overtime carries the fourth quarter\'s count', () => {
    const b = new FoulBook();
    for (let i = 0; i < 5; i++) b.record({ by: 0, seat: 2, on: 0, rule: 'reach_in' });
    b.newPeriod(2, 4);
    expect(b.team).toEqual([0, 0]); expect(b.personal[0][2]).toBe(5); expect(b.total).toEqual([5, 0]);
    b.record({ by: 0, seat: 1, on: 0, rule: 'reach_in' }); b.newPeriod(5, 4);
    expect(b.team).toEqual([1, 0]);
  });
  it('six fouls and he is out: the seat is an AI\'s, which starts clean', () => {
    expect(FOUL_OUT_AT).toBe(6);
    const b = new FoulBook();
    const outs = Array.from({ length: 6 }, () => b.record({ by: 0, seat: 3, on: 0, rule: 'charge' })!.fouledOut);
    expect(outs).toEqual([false, false, false, false, false, true]);
    expect(b.replaced[0]).toEqual([false, false, false, true, false]); expect(b.personal[0][3]).toBe(0); expect(b.fouledOut).toEqual([1, 0]);
    expect(b.record({ by: 0, seat: 3, on: 0, rule: 'charge' })).toMatchObject({ personal: 1, fouledOut: false });
  });
});

describe('the rules: a foul stops play and is ruled', () => {
  it('a foul on a missed two: two free throws, the state is the line, nothing runs', () => {
    const g = live(6);
    g.shotReleased();
    const ws = g.foul({ by: 1, seat: 4, on: 2, rule: 'shooting_foul', shot: { made: false, three: false }, at: AT });
    expect(ws).toEqual([{ t: 'foul', rule: 'shooting_foul', kind: 'shooting', by: 1, seat: 4, on: 2, personal: 1, teamFouls: 1, bonus: false, shots: 2, counted: 0, ballTo: 0, spot: null }]);
    expect(g.state).toBe('freeThrows'); expect(g.ft).toEqual({ team: 0, seat: 2, total: 2, taken: 0, made: 0 });
    const left = g.periodLeft; expect(g.tick(30, fr(6))).toEqual([]); expect(g.periodLeft).toBe(left);
    expect(g.score).toEqual([0, 0]);
  });
  it('a three: three shots. A make under the foul counts, then one shot', () => {
    const g = live(6);
    expect(g.foul({ by: 1, seat: 0, on: 1, rule: 'shooting_foul', shot: { made: false, three: true }, at: AT })[0]).toMatchObject({ shots: 3 });
    const h = live(6);
    const w = h.foul({ by: 1, seat: 0, on: 1, rule: 'and_one', shot: { made: true, three: false }, points: 2, at: AT })[0];
    expect(w).toMatchObject({ rule: 'and_one', shots: 1, counted: 2 }); expect(h.score).toEqual([2, 0]); expect(h.ft?.total).toBe(1);
    const k = live(6);
    k.foul({ by: 1, seat: 0, on: 1, rule: 'and_one', shot: { made: true, three: true }, points: 3, at: AT });
    expect(k.score).toEqual([3, 0]); expect(k.ft?.total).toBe(1);
  });
  it('each free throw is a point; after the last MAKE the other team throws in from behind that end line', () => {
    const g = live(6);
    g.foul({ by: 1, seat: 4, on: 2, rule: 'shooting_foul', shot: { made: false, three: false }, at: AT });
    expect(g.freeThrow(true)).toEqual([{ t: 'free_throw', by: 0, seat: 2, made: true, n: 1, of: 2, last: false, live: false, spot: null }]);
    expect(g.state).toBe('freeThrows'); expect(g.score).toEqual([1, 0]);
    const [w] = g.freeThrow(true);
    expect(w).toMatchObject({ t: 'free_throw', made: true, n: 2, of: 2, last: true, live: false }); expect((w as { spot: { line: string } }).spot.line).toBe('end');
    expect(g.score).toEqual([2, 0]); expect(g.state).toBe('dead'); expect(g.offence).toBe(1); expect(g.ft).toBeNull();
    expect(g.spot!.at.z).toBe(FULL_COURT.LENGTH_M / 2);                         // behind the rim team 0 was shooting at
    expect(g.freeThrow(true)).toEqual([]);                                     // the trip is over
  });
  it('a MISS of the last one is a live ball: the defence\'s board is its possession, the offence\'s is 14 on the clock', () => {
    const g = live(6);
    g.foul({ by: 1, seat: 4, on: 2, rule: 'shooting_foul', shot: { made: false, three: false }, at: AT });
    expect(g.freeThrow(false)[0]).toMatchObject({ made: false, last: false, live: false }); expect(g.state).toBe('freeThrows');   // the first miss is dead
    expect(g.freeThrow(false)[0]).toMatchObject({ made: false, last: true, live: true }); expect(g.state).toBe('live'); expect(g.score).toEqual([0, 0]);
    const poss = g.possessions[1];
    expect(g.rebound(1, { x: 0, z: 11 })).toEqual([]); expect(g.offence).toBe(1); expect(g.possessions[1]).toBe(poss + 1); expect(g.liveStart).toBe(true);
    expect(g.shotClock).toBe(SHOT_CLOCK_SEC);
    const h = live(6);
    h.foul({ by: 1, seat: 4, on: 2, rule: 'and_one', shot: { made: true, three: false }, points: 2, at: AT });
    h.freeThrow(false); expect(h.state).toBe('live');
    h.rebound(0, { x: 0, z: 11 }); expect(h.offence).toBe(0); expect(h.shotClock).toBe(SHOT_CLOCK_OFF_REBOUND_SEC); expect(h.score).toEqual([2, 0]);
  });
  it('a foul away from a shot: the offence throws it in (the clock up to 14 in the frontcourt, a new 24 in the backcourt)', () => {
    const g = live(6);
    run(g, 15, fr(6)); expect(g.shotClock).toBeLessThan(10);
    const [w] = g.foul({ by: 1, seat: 0, on: 0, rule: 'reach_in', at: AT });
    expect(w).toMatchObject({ t: 'foul', kind: 'defensive', shots: 0, bonus: false, ballTo: 0, teamFouls: 1 });
    expect(g.state).toBe('dead'); expect(g.offence).toBe(0); expect(g.shotClock).toBe(SHOT_CLOCK_OFF_REBOUND_SEC); expect(g.spot).not.toBeNull();
    const poss = g.possessions[0]; again(g); expect(g.possessions[0]).toBe(poss);   // the same possession
    const b = live(-6);
    run(b, 5, fr(-6));
    b.foul({ by: 1, seat: 0, on: 0, rule: 'reach_in', at: { x: 1, z: -8 } });
    expect(b.shotClock).toBe(SHOT_CLOCK_SEC);
  });
  it('the fifth team foul in the quarter: every foul is two shots; the next quarter it is the ball again', () => {
    const g = live(6);
    for (let i = 0; i < 4; i++) { expect(g.foul({ by: 1, seat: i, on: 0, rule: 'reach_in', at: AT })[0]).toMatchObject({ shots: 0, teamFouls: i + 1 }); again(g); }
    const [w] = g.foul({ by: 1, seat: 4, on: 3, rule: 'blocking_foul', at: AT });
    expect(w).toMatchObject({ shots: 2, bonus: true, teamFouls: 5, on: 3 }); expect(g.state).toBe('freeThrows'); expect(g.ft).toMatchObject({ team: 0, seat: 3, total: 2 });
    g.freeThrow(true); g.freeThrow(true); expect(g.score).toEqual([2, 0]);
    // team 0's own fouls are its own count
    again(g);
    expect(g.foul({ by: 0, seat: 0, on: 0, rule: 'reach_in', at: { x: 0, z: -8 } })[0]).toMatchObject({ shots: 0, teamFouls: 1 });
    // a new quarter
    const q = live(6, { length: { ...REC_LENGTH, periodSec: 20 } });
    for (let i = 0; i < 5; i++) { q.foul({ by: 1, seat: i, on: 0, rule: 'reach_in', at: AT }); if (q.state === 'freeThrows') { q.freeThrow(true); q.freeThrow(true); } again(q); }
    expect(q.fouls.team).toEqual([0, 5]);
    while (q.period === 1) { run(q, 30, fr(q.attackEndOf(q.offence) === 1 ? 6 : -6)); if (q.state === 'dead') again(q); }
    expect(q.fouls.team).toEqual([0, 0]); expect(q.fouls.personal[1]).toEqual([1, 1, 1, 1, 1]);
    expect(q.foul({ by: 1, seat: 0, on: 0, rule: 'reach_in', at: { x: 0, z: 0 } })[0]).toMatchObject({ shots: 0, teamFouls: 1 });
  });
  it('a charge: the other team\'s ball, a turnover, never shots — and it still counts toward the six and the five', () => {
    const g = live(6);
    for (let i = 0; i < 5; i++) {
      const who = g.offence;
      const [w] = g.foul({ by: who, seat: 0, on: 1, rule: 'charge', at: AT });
      expect(w).toMatchObject({ kind: 'offensive', shots: 0, ballTo: 1 - who }); expect(g.offence).toBe(1 - who); expect(g.state).toBe('dead');
      again(g);
    }
    expect(g.fouls.total).toEqual([3, 2]);
  });
  it('the sixth personal foul adds the foul-out whistle; the seat\'s count starts again for its AI', () => {
    const g = live(6, { length: DEFAULT_TARGET });
    let last: Whistle[] = [];
    for (let i = 0; i < 6; i++) { last = g.foul({ by: 1, seat: 2, on: 0, rule: 'reach_in', at: AT }); if (g.state === 'freeThrows') { g.freeThrow(false); g.freeThrow(true); } again(g); }
    expect(last.map((w) => w.t)).toEqual(['foul', 'foul_out']); expect(last[1]).toEqual({ t: 'foul_out', team: 1, seat: 2 });
    expect(g.fouls.replaced[1][2]).toBe(true); expect(g.fouls.personal[1][2]).toBe(0); expect(g.fouls.fouledOut).toEqual([0, 1]);
  });
  it('free throws can win a target game; a foul with the ball dead, and a rule that is not a foul, are nothing', () => {
    const g = live(6, { length: { kind: 'target', target: 2, winBy: 1 } });
    g.foul({ by: 1, seat: 0, on: 0, rule: 'shooting_foul', shot: { made: false, three: false }, at: AT });
    g.freeThrow(true);
    expect(g.freeThrow(true).map((w) => w.t)).toEqual(['free_throw', 'game_over']); expect(g.over).toBe(true);
    const h = new FullCourtGame(); h.tipOff(0);
    expect(h.foul({ by: 1, seat: 0, on: 0, rule: 'reach_in', at: AT })).toEqual([]); expect(h.fouls.total).toEqual([0, 0]);
    const k = live(6);
    expect(k.foul({ by: 1, seat: 0, on: 0, rule: 'three_seconds', at: AT })).toEqual([]); expect(k.state).toBe('live');
  });
  it('the horn waits for the line: free throws with no time left are shot, then the quarter ends', () => {
    const g = live(6, { length: { ...REC_LENGTH, periodSec: 3 } });
    run(g, 2.9, fr(6)); g.shotReleased(); run(g, 0.5, fr(10, 'shot')); expect(g.periodLeft).toBe(0);
    g.foul({ by: 1, seat: 0, on: 0, rule: 'shooting_foul', shot: { made: false, three: false }, at: AT });
    expect(g.freeThrow(true).map((w) => w.t)).toEqual(['free_throw']);
    expect(g.freeThrow(true).map((w) => w.t)).toEqual(['free_throw', 'period_end']); expect(g.period).toBe(2); expect(g.score).toEqual([2, 0]);
    const h = live(6, { length: { ...REC_LENGTH, periodSec: 3 } });
    run(h, 2.9, fr(6)); h.shotReleased(); run(h, 0.5, fr(10, 'shot'));
    h.foul({ by: 1, seat: 0, on: 0, rule: 'shooting_foul', shot: { made: false, three: false }, at: AT });
    h.freeThrow(true); h.freeThrow(false); expect(h.state).toBe('live');
    expect(h.rebound(1).map((w) => w.t)).toEqual(['period_end']); expect(h.period).toBe(2);
  });
});

describe('the line-up for a free throw', () => {
  const L = freeThrowLineUp();
  const all = [L.shooter, ...L.lane.map((s) => s.at), ...L.back.map((s) => s.at)];
  it('ten bodies: the shooter on the stripe, five in the lane places (three of the defence, two of the offence), four behind', () => {
    expect(all).toHaveLength(10);
    expect(Math.hypot(L.shooter.x - RIM_LOCAL.x, L.shooter.z - RIM_LOCAL.z)).toBeCloseTo(FREE_THROW_M, 6);
    expect(L.lane.filter((s) => s.team === 'defence')).toHaveLength(3); expect(L.lane.filter((s) => s.team === 'offence')).toHaveLength(2);
    expect(L.back.filter((s) => s.team === 'defence')).toHaveLength(2); expect(L.back.filter((s) => s.team === 'offence')).toHaveLength(2);
    expect(L.lane.slice(0, 2).every((s) => s.team === 'defence')).toBe(true);   // the defence has the places nearest the rim, both sides
    expect(L.lane[0].at.x).toBe(-L.lane[1].at.x);
  });
  it('nobody stands in the paint, the lane places are along its edges, and the four behind are outside the three-point line', () => {
    for (const s of L.lane) { expect(inLane(s.at)).toBe(false); expect(Math.abs(s.at.x)).toBeGreaterThan(FULL_COURT.LANE_HALF_W_M); expect(Math.abs(s.at.x)).toBeLessThan(FULL_COURT.LANE_HALF_W_M + 1); expect(s.at.z).toBeGreaterThan(BASELINE_LOCAL_Z + 1.75); expect(s.at.z).toBeLessThan(L.shooter.z); }
    const rim3 = new Vector3(RIM_LOCAL.x, RIM_HEIGHT_M, RIM_LOCAL.z);
    for (const s of L.back) { expect(isThree(new Vector3(s.at.x, 0, s.at.z), rim3)).toBe(true); expect(s.at.z).toBeGreaterThan(L.shooter.z); }
  });
  it('no two bodies share a place: the nearest two are a lane place apart (0.85 m, the rule\'s own)', () => {
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) expect(Math.hypot(all[i].x - all[j].x, all[i].z - all[j].z)).toBeGreaterThanOrEqual(0.85 - 1e-9);
  });
});
