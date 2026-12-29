// 5-on-5 rec-run slice (2026-12-29), THE SOAK: sixteen whole seeded games (four 5-minute quarters, about 2 000 possessions) with the
// 5-on-5 pass read and rec-run realism on. Every game ends, nothing sticks, and the numbers are a basketball game's. The bounds are
// wide on purpose: they hold "sane", not a tuned value. scripts/probes/five/rec-sim.mts prints the same numbers over more seeds
// (30 seeds, 2026-12-29: 1.00 points a possession, 9.2 s a possession, turnovers 14 %, threes 31 % of shots at 30 %).
//
// What it does NOT hold, because the sim is not there yet (docs/FIVE-ON-FIVE-PLAN.md, "What the rec-run sim still gets wrong"):
// a real run takes 13–16 s a possession and passes two or three times; this one takes about 9 s and passes less than once.
import { describe, it, expect } from 'vitest';
import { simFiveOnFive, SIM, type FiveSimResult } from './fiveSim';
import { BoxScore } from './boxScore';
import { simRecRun, REC_RUN_SIM, personaOfSeat } from './recSession';
import { REC_PERSONAS, recPersona } from './recRun';
import { SHOT_CLOCK_SEC } from './rules';
import { INBOUND_SEC } from './inbound';
import type { Team } from './court';

const SEEDS = Array.from({ length: 16 }, (_, i) => i + 1);
const sumT = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);

describe('sixteen rec-run games, headless', () => {
  const games = SEEDS.map((seed) => { const box = new BoxScore(); return { r: simFiveOnFive({ seed, sim: REC_RUN_SIM, onEvent: box.on }), box }; });
  const rs = games.map((g) => g.r);
  const tot = (f: (r: FiveSimResult) => number) => rs.reduce((s, r) => s + f(r), 0);
  const poss = tot((r) => r.possessions), fga = tot((r) => r.shotsTotal), threes = tot((r) => r.threesAtt);

  it('a rec run plays with both new switches on; the sim ships them 0', () => {
    expect(REC_RUN_SIM).toEqual({ FIVE_PASS_ON: 1, REC_RUN_ON: 1 }); expect([SIM.FIVE_PASS_ON, SIM.REC_RUN_ON]).toEqual([0, 0]);
  });
  it('NO STUCK STATE: every game reaches the final horn with a winner, no soft lock, no stretch of play longer than the shot clock allows', () => {
    expect(poss).toBeGreaterThan(1800);
    for (const r of rs) {
      expect(r.finished, `seed ${r.seed}`).toBe(true); expect(r.winner === 0 || r.winner === 1).toBe(true); expect(r.softLocks).toBe(0);
      expect(r.score[0]).not.toBe(r.score[1]);
      expect(r.clockSec).toBeGreaterThanOrEqual(1200 - 1); expect((r.clockSec - 1200) % 150).toBeLessThan(1);
      expect(r.longestQuietSec).toBeLessThanOrEqual(SHOT_CLOCK_SEC + INBOUND_SEC + SIM.DEAD_WATCHDOG_SEC);
      expect(r.simSec).toBeLessThan(1200 * 2.5);                                            // dead balls and the line: not forever
    }
  });
  it('SCORES: each team between 35 and 110 in twenty minutes; a possession is worth 0.8 to 1.15 points', () => {
    for (const r of rs) for (const s of r.score) { expect(s, `seed ${r.seed}`).toBeGreaterThanOrEqual(35); expect(s).toBeLessThanOrEqual(110); }
    const ppp = tot((r) => r.score[0] + r.score[1]) / poss;
    expect(ppp).toBeGreaterThan(0.8); expect(ppp).toBeLessThan(1.15);
  });
  it('PACE: 7 to 16 seconds of clock a possession, and the shot clock almost never runs out', () => {
    const sec = tot((r) => r.clockSec) / poss;
    expect(sec).toBeGreaterThan(7); expect(sec).toBeLessThan(16);
    expect(tot((r) => r.turnovers.shot_clock)).toBeLessThanOrEqual(SEEDS.length / 2);
    expect(tot((r) => r.turnovers.eight_seconds)).toBeLessThanOrEqual(SEEDS.length / 2);     // the walk-up fits the eight seconds
  });
  it('TURNOVERS: 9 % to 20 % of possessions; a pass is picked off on fewer than 6 %', () => {
    const to = tot((r) => sumT(r.turnovers)) / poss, picks = tot((r) => r.turnovers.intercepted) / poss;
    expect(to).toBeGreaterThan(0.09); expect(to).toBeLessThan(0.2);
    expect(picks).toBeLessThan(0.06); expect(picks).toBeGreaterThan(0.005);                  // some passes are still thrown away: it is a rec run
  });
  it('SHOT MIX: threes 22–40 % of shots and 24–38 % made; 40–52 % from the field; shots at the rim and from mid-range both happen', () => {
    const three = threes / fga, threePct = tot((r) => r.shots.corner3.made + r.shots.arc3.made) / threes, fg = tot((r) => r.makes) / fga;
    expect(three).toBeGreaterThan(0.22); expect(three).toBeLessThan(0.4);
    expect(threePct).toBeGreaterThan(0.24); expect(threePct).toBeLessThan(0.38);
    expect(fg).toBeGreaterThan(0.4); expect(fg).toBeLessThan(0.52);
    expect(tot((r) => r.shots.rim.att) / fga).toBeGreaterThan(0.15); expect(tot((r) => r.shots.mid.att + r.shots.paint.att) / fga).toBeGreaterThan(0.15);
  });
  it('BOARDS, FOULS, THE LINE: the offence gets 17–33 % of misses; 10–30 fouls and 8–26 free throws a game', () => {
    const oreb = tot((r) => r.offRebounds) / tot((r) => r.offRebounds + r.defRebounds);
    expect(oreb).toBeGreaterThan(0.17); expect(oreb).toBeLessThan(0.33);
    const pf = tot((r) => r.foulsTotal) / SEEDS.length, ft = tot((r) => r.freeThrows.att) / SEEDS.length;
    expect(pf).toBeGreaterThan(10); expect(pf).toBeLessThan(30); expect(ft).toBeGreaterThan(8); expect(ft).toBeLessThan(26);
  });
  it('THE BOX SCORES ARE WHOLE: every game\'s lines add up to its score, every possession ended one way, help defence happened', () => {
    let helps = 0, ast = 0, pg = 0;
    for (const { r, box } of games) for (const t of [0, 1] as Team[]) {
      const T = box.teams[t];
      expect(box.points(t)).toBe(r.score[t]); expect(T.ended.scored + T.ended.turnover + T.ended.empty).toBe(T.possessions); expect(box.strayPoints).toBe(0);
      helps += T.total.helps; ast += T.total.ast; pg += box.lines[t][0].fga;
    }
    expect(helps / SEEDS.length).toBeGreaterThan(10);
    expect(ast / tot((r) => r.makes)).toBeGreaterThan(0.25); expect(ast / tot((r) => r.makes)).toBeLessThan(0.75);
    expect(pg / fga).toBeLessThan(0.45);                                                     // the point guard does not take half the shots
  });
  it('THE PASS READ DOES ITS JOB: on the same seeds, without it, more than twice as many passes are picked off', () => {
    const six = SEEDS.slice(0, 6);
    const without = six.reduce((s, seed) => s + simFiveOnFive({ seed, sim: { REC_RUN_ON: 1 } }).turnovers.intercepted, 0);
    const withIt = rs.slice(0, 6).reduce((s, r) => s + r.turnovers.intercepted, 0);
    expect(without).toBeGreaterThan(2 * withIt);
  });
  it('is deterministic: the same seed is the same game', () => {
    expect(simFiveOnFive({ seed: 3, sim: REC_RUN_SIM })).toEqual(rs[2]);
  });
});

describe('a rec run on one court: thirteen people, six short games, winners stay', () => {
  const SHORT = { length: { kind: 'clock' as const, periods: 4 as const, periodSec: 90, overtimeSec: 45 } };
  const run = simRecRun({ seed: 7, players: 13, games: 6, config: SHORT });
  it('every game finishes, and after each the winners are the five that stayed', () => {
    expect(run.games).toHaveLength(6);
    run.games.forEach((g, i) => {
      expect(g.result.finished).toBe(true); expect(g.result.softLocks).toBe(0); expect(g.box.final).toBe(true);
      const next = run.games[i + 1]; if (!next) return;
      expect(next.court[0]).toEqual(g.court[g.result.winner!]);
      expect(next.court[0].some((p) => next.court[1].includes(p))).toBe(false);
    });
  });
  it('everybody plays, nobody sits two games running with thirteen, and a player\'s points are his lines\'', () => {
    let pts = 0;
    run.players.forEach((p, i) => { expect(p.games, `player ${i}`).toBeGreaterThanOrEqual(2); expect(p.longestWait).toBeLessThanOrEqual(1); expect(p.wins).toBeLessThanOrEqual(p.games); expect(p.games + p.waited).toBe(6); pts += p.pts; });
    expect(pts).toBe(run.games.reduce((s, g) => s + g.result.score[0] + g.result.score[1], 0));   // thirteen people, no AI seats: every point is somebody's
    expect(run.players.reduce((s, p) => s + p.wins, 0)).toBe(6 * 5);
  });
  it('a player keeps his habits from game to game; an AI filling a seat plays the rules as written', () => {
    expect(personaOfSeat(4)).toBe(recPersona(4)); expect(personaOfSeat(null)).toBe(REC_PERSONAS.steady);
    const short = simRecRun({ seed: 3, players: 7, games: 2, config: SHORT });
    expect(short.games[0].court[1]).toEqual([5, 6, null, null, null]); expect(short.games.every((g) => g.result.finished)).toBe(true);
  });
  it('is deterministic', () => { expect(simRecRun({ seed: 7, players: 13, games: 2, config: SHORT }).games.map((g) => g.result)).toEqual(run.games.slice(0, 2).map((g) => g.result)); });
});
