// 5-on-5, the box score (rec-run slice, 2026-12-29): the headless game's events added up by player, held against the game's own
// counts. Also: a listener changes nothing, and with the two new switches at 0 the sim is the foundations game.
import { describe, it, expect } from 'vitest';
import { simFiveOnFive, SIM, type FiveEvent, type FiveSimResult } from './fiveSim';
import { BoxScore } from './boxScore';
import type { Team } from './court';

const EIGHT_MIN = { length: { kind: 'clock' as const, periods: 4 as const, periodSec: 120, overtimeSec: 60 } };
const play = (seed: number, sim: Record<string, number> = {}) => {
  const box = new BoxScore(); const events: FiveEvent[] = [];
  const r = simFiveOnFive({ seed, config: EIGHT_MIN, sim, onEvent: (e) => { events.push(e); box.on(e); } });
  return { r, box, events };
};
const tot = (box: BoxScore, k: 'fga' | 'fgm' | 'tpa' | 'tpm' | 'fta' | 'ftm' | 'oreb' | 'dreb' | 'pf' | 'stl' | 'tov' | 'ast' | 'pts') => box.teams[0].total[k] + box.teams[1].total[k];

const check = (r: FiveSimResult, box: BoxScore) => {
  // THE SCORE: each team's five lines add up to the game's score, and a line's points are its makes
  for (const t of [0, 1] as Team[]) {
    expect(box.points(t)).toBe(r.score[t]); expect(box.teams[t].total.pts).toBe(r.score[t]);
    for (const l of box.lines[t]) {
      expect(l.pts).toBe(2 * (l.fgm - l.tpm) + 3 * l.tpm + l.ftm);
      expect(l.fgm).toBeLessThanOrEqual(l.fga); expect(l.tpm).toBeLessThanOrEqual(l.tpa); expect(l.tpa).toBeLessThanOrEqual(l.fga); expect(l.ftm).toBeLessThanOrEqual(l.fta);
      expect(l.pf).toBeLessThanOrEqual(6 + 6);   // a seat can foul out once and its AI can foul again
    }
  }
  expect(box.final).toBe(true); expect(box.winner).toBe(r.winner); expect(box.score).toEqual(r.score);
  // SHOTS, THE LINE, THE BOARDS, FOULS: the same counts the sim keeps for itself
  expect(tot(box, 'fga')).toBe(r.shotsTotal); expect(tot(box, 'fgm')).toBe(r.makes); expect(tot(box, 'tpa')).toBe(r.threesAtt);
  expect(tot(box, 'fta')).toBe(r.freeThrows.att); expect(tot(box, 'ftm')).toBe(r.freeThrows.made);
  expect(tot(box, 'oreb')).toBe(r.offRebounds + r.ftRebounds.off); expect(tot(box, 'dreb')).toBe(r.defRebounds + r.ftRebounds.def);
  expect(tot(box, 'pf')).toBe(r.foulsTotal); expect([box.teams[0].total.pf, box.teams[1].total.pf]).toEqual(r.teamFouls);
  for (const z of ['rim', 'paint', 'mid', 'corner3', 'arc3'] as const) {
    expect(box.teams[0].zones[z].att + box.teams[1].zones[z].att).toBe(r.shots[z].att);
    expect(box.teams[0].zones[z].made + box.teams[1].zones[z].made).toBe(r.shots[z].made);
  }
  // TURNOVERS: every one is somebody's or the team's; a steal or a picked-off pass is a defender's steal
  expect(tot(box, 'tov')).toBe(Object.values(r.turnovers).reduce((a, b) => a + b, 0));
  expect(tot(box, 'stl')).toBe(r.turnovers.steal + r.turnovers.intercepted);
  // ASSISTS: never more than makes; nobody assists himself (the passer is another seat by construction)
  expect(tot(box, 'ast')).toBeLessThanOrEqual(r.makes); expect(tot(box, 'ast')).toBeGreaterThan(0);
  expect(box.teams[0].fastBreakPts + box.teams[1].fastBreakPts).toBe(r.fastBreakPoints);
  // THE POSSESSIONS ARE WHOLE: each ended exactly one way, and no point was scored outside one
  let poss = 0;
  for (const t of [0, 1] as Team[]) { const T = box.teams[t]; expect(T.ended.scored + T.ended.turnover + T.ended.empty).toBe(T.possessions); poss += T.possessions; }
  expect(poss).toBe(r.possessions); expect(box.strayPoints).toBe(0);
  expect(Math.abs(box.teams[0].possessions - box.teams[1].possessions)).toBeLessThanOrEqual(Math.max(4, r.periods + 2));   // they alternate, but for who starts a period
  expect(box.periods).toBe(r.periods);
};

describe('the box score adds up to the game', () => {
  it.each([7, 11, 23])('seed %i, the game as shipped', (seed) => { const { r, box } = play(seed); expect(r.finished).toBe(true); check(r, box); });
  it.each([7, 11, 23])('seed %i, with the 5-on-5 pass read and rec-run realism on', (seed) => {
    const { r, box } = play(seed, { FIVE_PASS_ON: 1, REC_RUN_ON: 1 }); expect(r.finished).toBe(true); expect(r.softLocks).toBe(0); check(r, box);
    expect(box.teams[0].total.helps + box.teams[1].total.helps).toBeGreaterThan(0);            // somebody helped
  });
  it('more than one man scores, and the five positions all touch the box score', () => {
    const { box } = play(7, { FIVE_PASS_ON: 1, REC_RUN_ON: 1 });
    for (const t of [0, 1] as Team[]) {
      expect(box.lines[t].filter((l) => l.pts > 0).length).toBeGreaterThanOrEqual(3);
      expect(box.lines[t].every((l) => l.fga + l.oreb + l.dreb + l.ast + l.stl + l.tov + l.pf > 0)).toBe(true);
    }
  });
});

describe('listening changes nothing, and the new switches ship 0', () => {
  it('the same seed with and without a listener is the same game to the last field', () => {
    for (const sim of [{}, { FIVE_PASS_ON: 1, REC_RUN_ON: 1 }]) {
      expect(play(13, sim).r).toEqual(simFiveOnFive({ seed: 13, config: EIGHT_MIN, sim }));
    }
  });
  it('both switches are 0, and at 0 nobody helps, no pass is redirected or held, and the habits are not read', () => {
    expect([SIM.FIVE_PASS_ON, SIM.REC_RUN_ON]).toEqual([0, 0]);
    const { r, box, events } = play(13);
    expect(events.some((e) => e.t === 'help' || e.t === 'pass_redirect' || e.t === 'pass_held')).toBe(false);
    expect(box.passRedirects + box.passHolds).toBe(0);
    const gunners = Array.from({ length: 5 }, () => ({ id: 'gunner' as const, shotBar: -0.45, getsBack: 0.01, helps: 0.01, boards: 3 }));
    expect(simFiveOnFive({ seed: 13, config: EIGHT_MIN, personas: [gunners, gunners] })).toEqual(r);
  });
  it('the events tell the game in order: it opens with a possession and closes with the final score', () => {
    const { r, events } = play(7);
    expect(events[0].t).toBe('possession'); const last = events[events.length - 1];
    expect(last).toEqual({ t: 'final', winner: r.winner, score: r.score });
    expect(events.filter((e) => e.t === 'possession').length).toBe(r.possessions);
    expect(events.filter((e) => e.t === 'period_end').length).toBeGreaterThanOrEqual(3);
  });
});
