// finish-p10 (NEX-07): the rules interpreter. The first milestone of NEX-07 — "a seeded scripted run gives bit-identical scores
// twice" — and the mechanics a creator's mode is made of: the meter, the wobble, still / pop / path targets, hits, misses, the
// combo, the win line, the four rule actions and the valves that keep a rule graph from spinning.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { newModeDef, sanitizeModeDef, PLACE_CORE, type StudioModeDef } from './modeDef';
import {
  MODE_RUN_LIMITS, arrivalPoint, createTargetAttackRun, flightSec, meterValue, seededRng, targetPos, targetUp, timeToPower,
} from './modeInterpreter';
import { BOT, playScripted, playWithBot, playedToEnd, type ScriptedInput } from './modeBot';

const mode = (x: Record<string, unknown>): StudioModeDef => sanitizeModeDef({ id: 'mode_test', ...x })!;
const ROW = mode({
  params: { round: { kind: 'shots', shots: 8 }, winLine: 40, combo: { every: 2, bonus: 5 } },
  targets: [
    { id: 'l', kind: 'still', at: [-2, 1], size: 0.5, points: 10 },
    { id: 'p', kind: 'pop', at: [2, 1.6], size: 0.4, points: 20, pop: { up: 1.5, cycle: 4, offset: 0.5 } },
    { id: 's', kind: 'path', at: [-3, 0.8], size: 0.5, points: 15, path: { to: [3, 0.8], seconds: 3 } },
  ],
  rules: [{ name: 'combo line', nodes: [{ id: 'c', kind: 'onCombo', params: { count: 2 } }, { id: 'r', kind: 'showResult', params: { text: 'DOUBLE' } }, { id: 'n', kind: 'spawnTarget', params: { x: 0, y: 2, points: 25 } }], edges: [{ from: 'c', to: 'r' }, { from: 'c', to: 'n' }] }],
});

/** A fixed script: aim, start the meter, release `hold` ticks later; one shot every `gap` ticks. */
function script(shots: Array<{ aim: [number, number]; hold: number }>, gap = 90): ScriptedInput[] {
  const out: ScriptedInput[] = [];
  shots.forEach((s, i) => { const t = 5 + i * gap; out.push({ tick: t, aim: s.aim, press: true }, { tick: t + s.hold, press: true }); });
  return out;
}
const SCRIPT = script([
  { aim: [-2, 1], hold: 40 }, { aim: [2, 1.6], hold: 38 }, { aim: [0, 0.8], hold: 50 }, { aim: [0, 2], hold: 41 },
  { aim: [3, 2.4], hold: 55 }, { aim: [-3.5, 0.3], hold: 20 }, { aim: [1, 1], hold: 44 }, { aim: [0, 1.2], hold: 39 },
]);

afterEach(() => { vi.restoreAllMocks(); });

describe('THE FIRST MILESTONE: a seeded scripted run gives bit-identical scores twice', () => {
  it('the same seed and the same scripted inputs: every number, every line and the event log are identical', () => {
    const a = playScripted(ROW, 7, SCRIPT)!, b = playScripted(ROW, 7, SCRIPT)!;
    expect(a).not.toBeNull();
    expect(a.shots).toBe(8);
    expect(b).toEqual(a);
    expect(Object.is(a.score, b.score) && Object.is(a.elapsed, b.elapsed)).toBe(true);
    expect(b.digest).toBe(a.digest);
    expect(b.log.join('\n')).toBe(a.log.join('\n'));
    // the control: the seed is what the stream reads — another seed moves the wobble, so the log differs
    const c = playScripted(ROW, 8, SCRIPT)!;
    expect(c.digest).not.toBe(a.digest);
  });

  it('the bot\'s run is bit-identical twice too, and never touches Math.random (its only randomness is the seeded stream)', () => {
    const spy = vi.spyOn(Math, 'random').mockImplementation(() => { throw new Error('Math.random was called'); });
    const a = playWithBot(ROW, 7), b = playWithBot(ROW, 7);
    expect(spy).not.toHaveBeenCalled();
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
    expect(playedToEnd(a.result)).toBe(true);
  });

  it('seededRng is mulberry32: fixed values for seed 7 (a change of generator is a change of every recorded run)', () => {
    const r = seededRng(7);
    expect([r(), r(), r()].map((x) => x.toFixed(10))).toEqual(seededRngGolden);
  });
});
/** mulberry32(7)'s first three draws, recorded 2026-12-15. */
const seededRngGolden = ['0.0117047532', '0.0619582576', '0.9769076328'];

describe('the PLACE core, copied from the penalty', () => {
  it('the meter rises 0 → 1 → 0 at 3.4 rad/s; timeToPower is its inverse on the way up', () => {
    expect(meterValue(0)).toBeCloseTo(0, 12);
    expect(meterValue(Math.PI / PLACE_CORE.meterRate)).toBeCloseTo(1, 12);
    for (const p of [0.1, 0.5, 0.8, 0.99]) expect(meterValue(timeToPower(p))).toBeCloseTo(p, 12);
  });
  it('a full-power strike has no wobble; a soft one wobbles up to (1 − p) × 0.5 × 1.2 either way; past 0.88 it lifts', () => {
    expect(arrivalPoint([1, 1], 1, 11, 0)[0]).toBeCloseTo(1, 12);
    expect(arrivalPoint([0, 1], 0.5, 11, 1)[0]).toBeCloseTo(0.25 * 1.2, 12);
    expect(arrivalPoint([0, 1], 0.5, 11, 0)[0]).toBeCloseTo(-0.25 * 1.2, 12);
    expect(arrivalPoint([0, 1], 0.88, 11, 0.5)).toEqual([0, 1]);
    expect(arrivalPoint([0, 1], 1, 11, 0.5)[1]).toBeCloseTo(1 + 11 * Math.tan((14 * Math.PI) / 180), 12);
    expect(flightSec(1, 11)).toBeCloseTo(11 / 30, 12);
  });
  it('a pop target is up inside its window; a path target slides there and back', () => {
    const pop = { kind: 'pop' as const, pop: { up: 1, cycle: 3, offset: 0.5 }, born: 0 };
    expect([0.2, 0.6, 1.4, 1.6, 3.6].map((t) => targetUp(pop, t))).toEqual([false, true, true, false, true]);
    const path = { kind: 'path' as const, at: [-2, 1] as [number, number], path: { to: [2, 1] as [number, number], seconds: 2 }, born: 0 };
    expect(targetPos(path, 0)).toEqual([-2, 1]);
    expect(targetPos(path, 1)).toEqual([0, 1]);
    expect(targetPos(path, 2)).toEqual([2, 1]);
    expect(targetPos(path, 3)).toEqual([0, 1]);
  });
});

describe('a round', () => {
  it('a hit scores the target\'s points, takes it down and builds the combo; a combo every N adds its bonus; a miss breaks it', () => {
    const m = mode({ params: { round: { kind: 'shots', shots: 3 }, winLine: 25, combo: { every: 2, bonus: 5 } }, targets: [{ id: 'a', kind: 'still', at: [-2, 1], size: 0.6, points: 10 }, { id: 'b', kind: 'still', at: [2, 1], size: 0.6, points: 10 }] });
    const run = createTargetAttackRun(m, { seed: 1 });
    const shoot = (x: number, y: number) => {
      run.aim(x, y); run.press();
      for (let i = 0; i < Math.round(timeToPower(0.8) * 60); i++) run.tick(1 / 60);   // 0.8: under the over-the-bar zone (from 0.88)
      run.press();
      for (let i = 0; i < 60 && run.snapshot().phase === 'flight'; i++) run.tick(1 / 60);
    };
    shoot(-2, 1);
    expect(run.snapshot()).toMatchObject({ score: 10, hits: 1, combo: 1 });
    shoot(0, 0.3);   // nothing there
    expect(run.snapshot()).toMatchObject({ score: 10, misses: 1, combo: 0 });
    shoot(2, 1);
    const r = run.result()!;
    expect(r).toMatchObject({ practice: true, rewards: 'none', score: 20, hits: 2, misses: 1, shots: 3, reason: 'cleared', won: false });
    expect(Object.keys(r).sort()).toEqual(['bestCombo', 'digest', 'elapsed', 'hits', 'lines', 'log', 'misses', 'modeId', 'practice', 'reason', 'rewards', 'score', 'seed', 'shots', 'won']);
  });

  it('a shots round ends when the last ball lands; a clock round when the clock runs out (a ball in the air is void)', () => {
    const shots = playWithBot(mode({ params: { round: { kind: 'shots', shots: 2 }, winLine: 0 }, targets: Array.from({ length: 4 }, (_, i) => ({ kind: 'still', at: [-3 + i * 2, 1], points: 5 })) }), 3).result;
    expect(shots).toMatchObject({ reason: 'shots', shots: 2 });
    const clock = playWithBot(mode({ params: { round: { kind: 'clock', seconds: 10 } }, targets: [{ kind: 'pop', at: [0, 1], pop: { up: 0.5, cycle: 20, offset: 30 } }] }), 3).result;
    expect(clock.reason).toBe('time');
    expect(clock.elapsed).toBeGreaterThanOrEqual(10);
    expect(clock.elapsed).toBeLessThan(10 + BOT.dt * 1.5);
  });

  it('won: the win line when there is one, else clearing every target', () => {
    expect(playWithBot(mode({ params: { winLine: 10 }, targets: [{ kind: 'still', at: [0, 1], size: 1, points: 10 }] }), 1).result.won).toBe(true);
    expect(playWithBot(mode({ params: { winLine: 0 }, targets: [{ kind: 'still', at: [0, 1], size: 1, points: 10 }] }), 1).result).toMatchObject({ won: true, reason: 'cleared' });
  });

  it('an empty mode ends at once as empty (publish refuses it anyway: modeProblems)', () => {
    expect(playWithBot(newModeDef('e', undefined, 'e'), 1).result.reason).toBe('empty');
  });
});

describe('rules: add points, spawn a target, end the round, show a result', () => {
  it('the four actions do what they say', () => {
    const m = mode({
      params: { round: { kind: 'shots', shots: 5 }, winLine: 1000 },
      targets: [{ id: 'a', kind: 'still', at: [0, 1], size: 0.6, points: 10 }],
      rules: [
        { nodes: [{ id: 's', kind: 'onRoundStart' }, { id: 'l', kind: 'showResult', params: { text: 'GO' } }], edges: [{ from: 's', to: 'l' }] },
        { nodes: [{ id: 'h', kind: 'onHit' }, { id: 'p', kind: 'addPoints', params: { points: 7 } }, { id: 'n', kind: 'spawnTarget', params: { x: 2, y: 1.5, points: 30, size: 0.6 } }], edges: [{ from: 'h', to: 'p' }, { from: 'h', to: 'n' }] },
        { nodes: [{ id: 'q', kind: 'onScore', params: { points: 50 } }, { id: 'w', kind: 'endRound', params: { result: 'win' } }], edges: [{ from: 'q', to: 'w' }] },
      ],
    });
    const r = playWithBot(m, 5).result;
    expect(r.lines[0].text).toBe('GO');
    expect(r.reason).toBe('rule');
    expect(r.won).toBe(true);   // the rule's result overrides the (unreached) win line
    expect(r.score).toBeGreaterThanOrEqual(50);
    expect(r.log.some((l) => l.includes('spawn spawn1'))).toBe(true);
  });

  it('a chance condition reads the seeded stream (same seed, same branch)', () => {
    const m = mode({ params: { round: { kind: 'shots', shots: 6 } }, targets: Array.from({ length: 6 }, (_, i) => ({ kind: 'still', at: [-3 + i * 1.2, 1], size: 0.5 })), rules: [{ nodes: [{ id: 'h', kind: 'onHit' }, { id: 'c', kind: 'chance', params: { p: 0.5 } }, { id: 'p', kind: 'addPoints', params: { points: 100 } }], edges: [{ from: 'h', to: 'c' }, { from: 'c', to: 'p' }] }] });
    const a = playWithBot(m, 11).result, b = playWithBot(m, 11).result;
    expect(a.score).toBe(b.score);
    expect(a.digest).toBe(b.digest);
  });

  it('valves: a spawn storm stops at the spawn cap, a burst of actions at the per-second cap, and nothing spins', () => {
    const storm = mode({
      params: { round: { kind: 'clock', seconds: 60 } },
      targets: [{ kind: 'still', at: [0, 1], size: 1.5 }],
      rules: [
        { nodes: [{ id: 't', kind: 'onTimer', params: { seconds: 1, repeat: 'every' } }, ...Array.from({ length: 10 }, (_, i) => ({ id: `s${i}`, kind: 'spawnTarget', params: { x: -3 + i * 0.6, y: 1 } }))], edges: Array.from({ length: 10 }, (_, i) => ({ from: 't', to: `s${i}` })) },
      ],
    });
    const run = createTargetAttackRun(storm, { seed: 1 });
    for (let i = 0; i < 61 * 60 && !run.done; i++) run.tick(1 / 60);   // a second over the clock: sixty-steps of 1/60 sum to just under 60
    const r = run.result()!;
    const spawned = r.log.filter((l) => / spawn spawn\d+ /.test(` ${l.split('|')[1]} `)).length;
    expect(spawned).toBeLessThanOrEqual(MODE_RUN_LIMITS.spawns);
    expect(r.log.some((l) => l.includes('valve'))).toBe(true);   // 10 actions a second against a valve of 8
    expect(Math.max(...[...r.log.map((l) => l.split('|')[0])].map(Number))).toBeLessThanOrEqual(60.1);
    expect(r.reason).toBe('time');
  });

  it('a chain (score → add points → score …) is bounded: each score line fires once', () => {
    const chain = mode({
      params: { round: { kind: 'shots', shots: 1 }, winLine: 0 },
      targets: [{ kind: 'still', at: [0, 1], size: 1.5, points: 10 }, { kind: 'still', at: [3, 2], size: 0.3, points: 10 }],
      rules: Array.from({ length: 8 }, (_, i) => ({ nodes: [{ id: 'q', kind: 'onScore', params: { points: 10 + i } }, { id: 'p', kind: 'addPoints', params: { points: 1 } }], edges: [{ from: 'q', to: 'p' }] })),
    });
    const r = playWithBot(chain, 1).result;
    expect(r.score).toBe(10 + 8);
    expect(r.reason).toBe('shots');
  });

  it('the hard stop: a round that never ends on its own stops at maxRunSec as stalled', () => {
    const m = mode({ params: { round: { kind: 'shots', shots: 3 } }, targets: [{ kind: 'still', at: [0, 1] }] });
    const run = createTargetAttackRun(m, { seed: 1 });
    for (let i = 0; i < (MODE_RUN_LIMITS.maxRunSec + 1) * 4 && !run.done; i++) run.tick(0.25);   // nobody ever shoots
    expect(run.result()!.reason).toBe('stalled');
  });
});
