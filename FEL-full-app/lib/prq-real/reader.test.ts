// The reader and play: what is read from storage, who is read at all, what is never a result, and that only a casual run is nudged.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
const knobs = vi.hoisted(() => new Map<string, number>());
vi.mock('../feel-panel/feel', () => ({ feel: (id: string, def: number) => (knobs.has(id) ? knobs.get(id)! : def) }));
import { fromCombine, jumpFromAssessment, liftsFrom, movementFromAssessment, pushUpsFromLog, standFromScreen, timesBody, unnamedEntries, type LoggedSet } from './fromStored';
import { COMBINE_SQL, loadPrqReal, type PrqRealDb } from './server';
import { scoreOf } from './client';
import { casualBody } from './mark';
import { PRQ_CASUAL_POINTS, nudgeAthlete, nudgePoints } from './casual';
import { gradeForPlay, scoreForGates, scoreForPlay } from './play';
import { bodyPrq } from './score';
import { prqGrade } from '../prq';
import { prqMaxHp, prqSpeedMult } from '../babylon/core/PrqVitals';
import { loadRatedTuning, TODAY_RUN } from '../babylon/hoops/ratedPlay';
import { NEUTRAL_RATINGS, sameAsToday } from '../babylon/hoops/ratings';
import { COMPETITIVE_PARAMS } from '../babylon/core/playFrame';
import { resetCombineProbe } from '../combine/store';
import { resetReadinessProbe } from '../coach/readiness/store';

beforeEach(() => { knobs.clear(); resetCombineProbe(); resetReadinessProbe(); });

const NOW = new Date('2026-12-27T12:00:00Z');
const day = (d: number) => new Date(NOW.getTime() - d * 86_400_000);
const jump = (index: number, heightCm: number, more = {}) => ({ index, valid: true, flightMs: 500, heightCm, method: 'refined', heightSdCm: 0.7, quality: { flags: [], clean: true }, ...more });
const side = (score03: number, more = {}) => ({ score100: 80, score03, repsValid: 3, repsTotal: 3, complete: true, metrics: {}, faults: [], ...more });
const t = (id: string, sides: object, more = {}) => ({ id, status: 'scored', confidence: 0.9, score100: 80, score03: 2, sides, asymmetry: null, ...more });
const T5 = t('T5', {}, { t5: { bestHeightCm: 38, bestFlightMs: 550, bestJump: 2, poseFps: 60, cameraFps: 60, fpsLow: false, heightPlusMinusCm: 1.4, cvPct: 3, jumps: [jump(1, 36), jump(2, 38), jump(3, 70, { valid: false })] } });
const SCREEN = { tests: [T5, t('T1', { both: side(3) }), t('T2', { left: side(3, { metrics: { tibia: 40 } }), right: side(2, { metrics: { tibia: 33 } }) }), t('T3', { left: side(1), right: side(1, { complete: false }) })] };

describe('what a stored row becomes', () => {
  it('the Quick Screen jump: the best rated, the average of its counted jumps beside it, its own error', () => {
    const before = JSON.stringify(SCREEN), j = jumpFromAssessment(SCREEN, day(1))!;
    expect(j).toMatchObject({ test: 'cmjHips', value: 38, avg: 37, unit: 'cm', how: 'camera', at: day(1).toISOString() });
    expect(j.te!).toBeGreaterThan(1);
    expect(JSON.stringify(SCREEN), 'the stored row is not touched').toBe(before);
    expect(jumpFromAssessment({ tests: [{ ...T5, status: 'notScored' }] }, day(1))).toBeNull();
    for (const junk of [null, {}, { tests: 'x' }, { tests: [null] }]) expect(jumpFromAssessment(junk, day(1))).toBeNull();
  });
  it('its movement tests: three steps, both sides or nothing', () => {
    expect(movementFromAssessment(SCREEN, day(1)).map(({ at: _, how: __, ...m }) => m)).toEqual([
      { check: 'overheadSquat', both: 'meets' }, { check: 'ankle', left: 'meets', right: 'borderline', leftDeg: 40, rightDeg: 33 }]);
  });
  it('a screen the server did not grade is not a result', () => {
    expect(standFromScreen({ screen: 'modified', results: [{ checkId: 'singleLeg', side: 'left', grade: 'stable' }] }, day(1))).toEqual([]);
  });
  it('a combine: the stopwatch is "coach timed", lower is the best time, the other stations are left out', () => {
    const r = (stationId: string, value: number | null, method = 'hand') => ({ eventId: 'e', stationId, value, method, recordedAt: day(2) });
    expect(fromCombine([r('sprint:40yd', 5.3), r('sprint:40yd', 5.2), r('sprint:40yd', null), r('agility:three-cone', 7), r('skill:x', 80, 'camera'), r('cmj:standing', 40, 'camera')]).map((x) => [x.test, x.value, x.avg, x.how]))
      .toEqual([['sprint40yd', 5.2, 5.25, 'coach'], ['cmjHips', 40, undefined, 'camera']]);
  });
  it('typed with no test name: handed back to be named, newest first; a game, a camera score and a typed score never are', () => {
    const e = (attribute: string, value: number, unit: string, source = 'manual', d = 1) => ({ attribute, value, unit, source, measuredAt: day(d) });
    expect(unnamedEntries([e('speed', 4.9, 'sec', 'manual', 9), e('speed', 4.8, 'sec'), e('strength', 225, 'lbs'), e('power', 61, 'score', 'camera'), e('agility', 55.2, 'score', 'drillResult'), e('mental', 3, 'x'), e('agility', 70, 'score')])
      .map((u) => [u.rating, u.value, u.unit])).toEqual([['speed', 4.8, 'sec'], ['strength', 225, 'lbs']]);
  });
  it('push-ups count only when nothing was left; the heaviest set of each lift, against a body weight that stays on the device', () => {
    const s = (name: string, reps: number, weightKg: number | null, rir: number | null = null): LoggedSet => ({ name, reps, weightKg, rir, at: day(3) });
    const log = [s('Push-ups', 10, null, 3), s('Push-ups', 31, null, 0), s('Incline push-up', 50, null, 0), s('Back Squat', 5, 100), s('Back Squat', 3, 110), s('Goblet squat', 8, 30), s('Dumbbell bench press', 8, 40)];
    expect(pushUpsFromLog(log).map((r) => r.value)).toEqual([31]);
    const lifts = liftsFrom(log, [{ lift: 'bench_press', loadKg: 80, reps: 4, at: day(1).getTime() }]);
    expect(lifts.map((l) => [l.lift, l.kg, l.reps, l.how])).toEqual([['squat', 110, 3, 'self'], ['bench', 80, 4, 'camera']]);
    expect([timesBody(lifts[0], 80), timesBody(lifts[0], null), timesBody(lifts[0], 0)]).toEqual([1.4, null, null]);
  });
});

/** A stand-in database that counts what is asked. */
function fake(dobYear: number | null, optedIn: boolean) {
  const asked: string[] = [];
  const many = (name: string, rows: unknown[]) => ({ findMany: async () => { asked.push(name); return rows; } });
  const db = {
    user: { findUnique: async () => ({ dobYear }) },
    scanSaveOptIn: { findUnique: async () => (optedIn ? { scope: 'jump_numbers', granted: true, revokedAt: null } : null) },
    prqEntry: many('prqEntry', [{ attribute: 'speed', value: 4.8, unit: 'sec', source: 'manual', measuredAt: day(3) }]),
    workoutScan: many('workoutScan', [{ kind: 'mirror_assessment', metrics: SCREEN, createdAt: day(1) }]),
    exerciseLog: many('exerciseLog', []),
    $executeRawUnsafe: async () => 0,
    $queryRawUnsafe: async (sql: string, ...v: unknown[]) => {
      asked.push(sql === COMBINE_SQL ? `combine:${String(v[0])}` : 'sql');
      if (sql.includes(`'CombineResult'`)) return [{ ok: 1 }];
      if (sql === COMBINE_SQL) return [{ eventId: 'e', stationId: 'sprint:40yd', value: 5.3, method: 'hand', recordedAt: day(2) }, { eventId: 'e', stationId: 'cmj:standing', value: 45, method: 'camera', recordedAt: day(2) }];
      return [];
    },
  };
  return { db: db as unknown as PrqRealDb, asked };
}

describe('who is read', () => {
  it('an adult who opted in: everything of theirs, and only their rows of a combine', async () => {
    const { db, asked } = fake(1992, true), d = await loadPrqReal(db, 'u1', NOW);
    expect(d.results.map((r) => [r.test, r.value, r.how])).toEqual([['cmjHips', 38, 'camera'], ['sprint40yd', 5.3, 'coach'], ['cmjHips', 45, 'camera']]);
    expect([d.who, d.dobYear, d.camera, d.movement.length, d.unnamed.length]).toEqual(['adult', 1992, true, 2, 1]);
    expect(asked).toContain('combine:u1');
    expect(scoreOf(d, 'male', NOW).ratings.find((r) => r.id === 'speed')).toMatchObject({ state: 'noComparison', rating: null });
  });
  it('an adult who did not: nothing a camera measured, whatever rows exist', async () => {
    const { db, asked } = fake(1992, false), d = await loadPrqReal(db, 'u1', NOW);
    expect(d.results.map((r) => r.test)).toEqual(['sprint40yd']);
    expect([d.camera, d.movement, d.hoops]).toEqual([false, [], null]);
    expect(asked).not.toContain('workoutScan');
  });
  it('13 to 17, under 13 and no birth year: not one row is read and no birth year is sent back', async () => {
    for (const [y, who] of [[2011, 'teen'], [2008, 'teen'], [2016, 'none'], [null, 'none']] as const) {
      const { db, asked } = fake(y, true);
      expect(await loadPrqReal(db, 'u1', NOW)).toEqual({ who, dobYear: null, camera: false, results: [], movement: [], unnamed: [], lifts: [], hoops: null });
      expect(asked, String(y)).toEqual([]);
    }
  });
  it('a read that fails costs its rows, not the answer', async () => {
    const { db } = fake(1992, true);
    db.workoutScan.findMany = async () => { throw new Error('down'); };
    expect((await loadPrqReal(db, 'u1', NOW)).results.map((r) => r.test)).toEqual(['sprint40yd', 'cmjHips']);
  });
  it('it only reads', () => {
    expect(readFileSync('lib/prq-real/server.ts', 'utf8') + readFileSync('app/api/prq/real/route.ts', 'utf8')).not.toMatch(/\.(create|createMany|update|updateMany|upsert|delete|deleteMany)\(|executeRaw\w*\(|export async function (POST|PUT|PATCH|DELETE)/);
  });
});

describe('casual hoops only (prq.casualOn)', () => {
  const view = { hoops: { ratings: { ...NEUTRAL_RATINGS }, position: 'wing', heightIn: 76 } };
  const real = { who: 'adult', dobYear: 1992, camera: true, movement: [], unnamed: [], lifts: [], hoops: null, results: [
    { test: 'cmjHips', value: 60, unit: 'cm', how: 'camera', at: new Date(Date.now() - 86_400_000).toISOString() }, { test: 'grip', value: 20, unit: 'kg', how: 'self', at: new Date(Date.now() - 86_400_000).toISOString() }] };
  const server = (body: unknown = real) => vi.fn(async (url: string) => ({ ok: body !== null || url !== '/api/prq/real', status: 200, json: async () => (url === '/api/prq/real' ? body : view) }) as unknown as Response);

  it('0: the body route is never asked and the run is today, field for field', async () => {
    const f = server(), r = await loadRatedTuning({}, '', f as never);
    expect(f.mock.calls.map((c) => c[0])).toEqual(['/api/v1/creator/hoops']);
    expect(sameAsToday(r.tuning)).toBe(true);
  });
  it('1: a high jump helps a finish by at most a quarter of the band; a weak grip costs nothing', async () => {
    knobs.set('prq.casualOn', 1);
    const r = await loadRatedTuning({}, '', server() as never);
    expect(r.athlete!.ratings).toEqual({ ...NEUTRAL_RATINGS, finishing: 50 + PRQ_CASUAL_POINTS });
    expect(r.tuning.finishContestScale).toBeCloseTo(1 - 0.15 / 4, 12);
    expect([r.tuning.topSpeedScale, r.tuning.slideSpeedScale, r.tuning.greenScale, r.heightIn]).toEqual([1, 1, 1, 76]);
  });
  it('ranked parity: at 1, every ranked, staked, arena, challenge, online and party run asks for nothing and plays today', async () => {
    knobs.set('prq.casualOn', 1); knobs.set('prq.realOn', 1);
    for (const k of COMPETITIVE_PARAMS) {
      const f = server();
      expect(await loadRatedTuning({}, `?${k}=1`, f as never), k).toEqual({ ...TODAY_RUN, why: 'ratingFree' });
      expect(f, k).not.toHaveBeenCalled();
    }
    for (const stamp of [{ felCompetitive: true }, { felRanked: true }]) expect((await loadRatedTuning(stamp, '', server() as never)).why).toBe('ratingFree');
  });
  it('no result, a refused, broken or slow answer: today', async () => {
    knobs.set('prq.casualOn', 1);
    for (const body of [null, {}, { ...real, results: [] }, { ...real, who: 'teen', dobYear: null }]) expect(sameAsToday((await loadRatedTuning({}, '', server(body) as never)).tuning)).toBe(true);
    const slow = vi.fn((url: string) => (url === '/api/prq/real' ? new Promise<Response>(() => {}) : Promise.resolve({ ok: true, status: 200, json: async () => view } as unknown as Response)));
    const r = await loadRatedTuning({}, '', slow as never, 30);
    expect([r.why, sameAsToday(r.tuning)]).toEqual(['rated', true]);
  });
  it('never worse, never past 90, nothing at 75', () => {
    expect([null, 60, 75, 87, 99].map((r) => nudgePoints(r, 10))).toEqual([0, 0, 0, 5, 10]);
    const a = { ratings: { ...NEUTRAL_RATINGS, finishing: 86, defense: 90 }, position: 'wing' as const, heightIn: 76 };
    const n = nudgeAthlete(a, [{ id: 'jump', rating: 99 }, { id: 'strength', rating: 99 }, { id: 'speed', rating: 60 }]);
    expect(n.ratings).toEqual({ ...a.ratings, finishing: 90 });
    expect(a.ratings.finishing).toBe(86);
  });
  it('a teen’s own results rate nothing, so nudge nothing', async () => {
    expect(await casualBody(server({ ...real, who: 'teen', dobYear: null }) as never)).toEqual({ ratings: [] });
    expect(bodyPrq({ dobYear: NOW.getFullYear() - 15, sex: null }, real.results as never, [], new Date()).ratings.every((r) => r.rating === null)).toBe(true);
  });
});

describe('the random seeds leave play (prq.realOn)', () => {
  it('0: what came in goes out, the same object', () => {
    knobs.set('prq.realOn', 0);   // (2026-12-28) it ships 1 now
    const g = prqGrade(85);
    expect(gradeForPlay(g)).toBe(g);
    expect([scoreForPlay(85), scoreForGates(41)]).toEqual([85, 41]);
  });
  it('1: every grade plays as a guest does, exactly 1.0, and no gate reads a seed', () => {
    knobs.set('prq.realOn', 1);
    for (const s of [0, 45, 65, 90]) {
      const g = gradeForPlay(prqGrade(s));
      expect([g.key, g.speedMult, g.hangBonus, prqSpeedMult(g), prqMaxHp(100, g.key), scoreForPlay(s)]).toEqual(['READY', 1, 0, 1, 100, 50]);
      expect(scoreForGates(s)).toBe(100);
    }
  });
  it('the doors a seed came through all ask first', () => {
    const src = (f: string) => readFileSync(f, 'utf8');
    expect(src('components/games/game-shell.tsx')).toContain('setProfile({ prq: scoreForPlay(j?.prq ?? 50), grade: gradeForPlay(j.grade), ');
    expect(src('components/games/karate-babylon.tsx')).toContain('prqBand: prqRealOn() ? null : band');
    expect(src('app/play/dunkduel/_components/prove-it.tsx')).toContain('&& !prqRealOn()) setPrq(');
    expect(src('lib/story-service.ts')).toContain('prqOverall: scoreForGates(prqOverall)');
  });
});
