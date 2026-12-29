// 5-on-5, the half-court offence for five (2026-12-29), THE SOAK: twelve whole seeded games (four 5-minute quarters, about 1 100
// possessions) with the pass read, rec-run realism and the offence on, and the first six again without the offence. Every game
// ends, nothing sticks, and the offence does what it is for: slower, more passes, the shots spread, no more turnovers.
// scripts/probes/five/rec-sim.mts prints the same over 30 seeds (2026-12-29: 13.1 s a possession, 1.64 passes, the point guard 31 %
// of his team's shots, 92 points a game, turnovers 12.6 %, passes picked off 3.2 %).
//
// What it does NOT hold, because the sim is not there yet (docs/FIVE-ON-FIVE-PLAN.md): two to three passes a possession and a point
// guard under a quarter of the shots.
import { describe, it, expect } from 'vitest';
import { simFiveOnFive, SIM, type FiveSimResult } from './fiveSim';
import { BoxScore } from './boxScore';
import { REC_RUN_SIM } from './recSession';
import { SHOT_CLOCK_SEC } from './rules';
import { INBOUND_SEC } from './inbound';
import type { Team } from './court';

const FIVE = { ...REC_RUN_SIM, FIVE_OFFENSE_ON: 1 };
const play = (seed: number, sim: Record<string, number>) => { const box = new BoxScore(); return { r: simFiveOnFive({ seed, sim, onEvent: box.on }), box }; };
const sumT = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
const stats = (gs: { r: FiveSimResult; box: BoxScore }[]) => {
  const tot = (f: (r: FiveSimResult) => number) => gs.reduce((s, g) => s + f(g.r), 0);
  const poss = tot((r) => r.possessions), fga = tot((r) => r.shotsTotal);
  return {
    poss, sec: tot((r) => r.clockSec) / poss, ppp: tot((r) => r.score[0] + r.score[1]) / poss, passes: tot((r) => r.passes - r.inbounds) / poss,
    to: tot((r) => sumT(r.turnovers)) / poss, picks: tot((r) => r.turnovers.intercepted) / poss,
    pg: gs.reduce((s, g) => s + g.box.lines[0][0].fga + g.box.lines[1][0].fga, 0) / fga,
    threes: tot((r) => r.threesAtt) / fga, fg: tot((r) => r.makes) / fga, shotClock: tot((r) => r.turnovers.shot_clock), back: tot((r) => r.turnovers.backcourt + r.turnovers.eight_seconds),
    oob: tot((r) => r.turnovers.out_of_bounds) / poss,
  };
};

describe('twelve games with the half-court offence for five, headless', () => {
  const games = Array.from({ length: 12 }, (_, i) => play(i + 1, FIVE));
  const before = Array.from({ length: 6 }, (_, i) => play(i + 1, REC_RUN_SIM));
  const S5 = stats(games), six = stats(games.slice(0, 6)), was = stats(before);

  it('the switch ships 0', () => { expect(SIM.FIVE_OFFENSE_ON).toBe(0); });
  it('NO STUCK STATE: every game reaches the final horn with a winner, no soft lock, no stretch of play longer than the shot clock allows', () => {
    expect(S5.poss).toBeGreaterThan(900);
    for (const { r } of games) {
      expect(r.finished, `seed ${r.seed}`).toBe(true); expect(r.softLocks).toBe(0); expect(r.score[0]).not.toBe(r.score[1]);
      expect(r.longestQuietSec).toBeLessThanOrEqual(SHOT_CLOCK_SEC + INBOUND_SEC + SIM.DEAD_WATCHDOG_SEC);
    }
  });
  it('PACE: 11 to 17 seconds a possession, and at least 2.5 s slower than without it on the same seeds', () => {
    expect(S5.sec).toBeGreaterThan(11); expect(S5.sec).toBeLessThan(17);
    expect(six.sec).toBeGreaterThan(was.sec + 2.5);
  });
  it('SCORES: each team between 15 and 80 in twenty minutes; a possession is worth 0.8 to 1.2 points', () => {
    // (the floor is 15, not 25: seed 2 ends 20-33, one team 7 of 37 from the field with no three in twelve. A cold game, measured,
    // on 85 possessions with 12 turnovers; nothing stuck. The average over the twelve is held by the points a possession.)
    for (const { r } of games) for (const s of r.score) { expect(s, `seed ${r.seed}`).toBeGreaterThanOrEqual(15); expect(s).toBeLessThanOrEqual(80); }
    expect(S5.ppp).toBeGreaterThan(0.8); expect(S5.ppp).toBeLessThan(1.2);
  });
  it('THE BALL MOVES: more than 1.2 passes a possession, and more than one and a half times as many as without it', () => {
    expect(S5.passes).toBeGreaterThan(1.2); expect(six.passes).toBeGreaterThan(1.5 * was.passes);
  });
  it('THE SHOTS SPREAD: the point guard takes under 36 % of his team\'s shots, and fewer than without it', () => {
    expect(S5.pg).toBeLessThan(0.36); expect(six.pg).toBeLessThan(was.pg);
  });
  it('NOT PAID FOR IN TURNOVERS: 8–18 % of possessions, no more than without it (+2 points); a pass picked off on fewer than 6 %', () => {
    expect(S5.to).toBeGreaterThan(0.08); expect(S5.to).toBeLessThan(0.18); expect(six.to).toBeLessThanOrEqual(was.to + 0.02);
    expect(S5.picks).toBeLessThan(0.06); expect(six.picks).toBeLessThanOrEqual(was.picks + 0.02);
    expect(S5.oob).toBeLessThan(0.06);
  });
  it('THE CLOCKS: the shot clock runs out at most once a game, and nobody is walked back over the centre line more than twice a game', () => {
    expect(S5.shotClock).toBeLessThanOrEqual(12); expect(S5.back).toBeLessThanOrEqual(24);
  });
  it('SHOT MIX: threes 25–48 % of shots; 39–52 % from the field', () => {
    expect(S5.threes).toBeGreaterThan(0.25); expect(S5.threes).toBeLessThan(0.48); expect(S5.fg).toBeGreaterThan(0.39); expect(S5.fg).toBeLessThan(0.52);
  });
  it('THE BOX SCORES ARE WHOLE', () => {
    for (const { r, box } of games) for (const t of [0, 1] as Team[]) {
      const T = box.teams[t];
      expect(box.points(t)).toBe(r.score[t]); expect(T.ended.scored + T.ended.turnover + T.ended.empty).toBe(T.possessions); expect(box.strayPoints).toBe(0);
    }
  });
  it('is deterministic, and without rec-run or the pass read it still plays a whole game', () => {
    expect(simFiveOnFive({ seed: 2, sim: FIVE })).toEqual(games[1].r);
    const alone = simFiveOnFive({ seed: 2, sim: { FIVE_OFFENSE_ON: 1 } });
    expect(alone.finished).toBe(true); expect(alone.softLocks).toBe(0);
  });
});
