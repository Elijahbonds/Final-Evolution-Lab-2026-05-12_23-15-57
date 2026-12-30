// quality pass 5, item #50: challenge progress updates correctly in play, survives a reload, and cannot be farmed by idling.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  CHALLENGE_MODES, CHALLENGE_STORE_KEY, DAILY_COUNT, DAILY_POOL, SEEN_MAX, WEEKLY_COUNT, WEEKLY_POOL, challengeView, countRun,
  dailyChallenges, emptyChallengeState, readChallengeState, rollover, utcDay, utcWeek, weeklyChallenges, writeChallengeState,
  type ChallengeDef, type ChallengeRun, type ChallengeState, type ChallengeStorage,
} from './challenges';
import { runForChallenges } from '@/components/progress/challenges-card';
import { PROGRESS_CHALLENGES, challengesOn } from './switches';

const mem = (init: Record<string, string> = {}) => { const m = new Map(Object.entries(init)); const s: ChallengeStorage & { m: Map<string, string> } = { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } }; return s; };
const T = Date.parse('2026-12-22T18:00:00Z');   // a Tuesday
const DAY = 86_400_000;
const run = (c: ChallengeDef, n: number, id: string, more: Partial<ChallengeRun> = {}): ChallengeRun =>
  ({ mode: c.modes[0], accepted: true, sessionId: id, score: 10, stats: { [c.stats[0]]: n }, ...more });
const progressOf = (s: ChallengeState, id: string, at = T): number => { const v = challengeView(s, at); return [...v.daily, ...v.weekly].find((c) => c.id === id)!.progress; };

describe('the day and the week', () => {
  it('the UTC day and its Monday', () => {
    expect(utcDay(T)).toBe('2026-12-22');
    expect(utcWeek(T)).toBe('2026-12-21');
    expect(utcWeek(Date.parse('2026-12-27T23:59:59Z'))).toBe('2026-12-21');   // Sunday
    expect(utcWeek(Date.parse('2026-12-28T00:00:00Z'))).toBe('2026-12-28');   // Monday
  });
  it('the same challenges for everyone on a day and a week, the right count, never two of one mode on a list', () => {
    for (let i = 0; i < 60; i++) {
      const day = utcDay(T + i * DAY), week = utcWeek(T + i * 7 * DAY);
      const d = dailyChallenges(day), w = weeklyChallenges(week);
      expect(d).toEqual(dailyChallenges(day)); expect(w).toEqual(weeklyChallenges(week));
      expect(d.length).toBe(DAILY_COUNT); expect(w.length).toBe(WEEKLY_COUNT);
      expect(new Set(d.map((c) => c.modes[0])).size).toBe(d.length);
      expect(new Set(w.map((c) => c.modes[0])).size).toBe(w.length);
    }
    // every challenge in the pools comes up
    const seenD = new Set<string>(), seenW = new Set<string>();
    for (let i = 0; i < 200; i++) { dailyChallenges(utcDay(T + i * DAY)).forEach((c) => seenD.add(c.id)); weeklyChallenges(utcWeek(T + i * 7 * DAY)).forEach((c) => seenW.add(c.id)); }
    expect(seenD.size).toBe(DAILY_POOL.length); expect(seenW.size).toBe(WEEKLY_POOL.length);
  });
  it('the pools: unique ids, plain words, a target a run can move, tied to a stat the mode reports', () => {
    const all = [...DAILY_POOL, ...WEEKLY_POOL];
    expect(new Set(all.map((c) => c.id)).size).toBe(all.length);
    for (const c of all) {
      expect(c.text, c.id).toMatch(/^[A-Z][a-z]+ \d+ /);                       // the action first, then the number
      expect(c.text.split(' ').length, c.id).toBeLessThanOrEqual(12);
      expect(c.target, c.id).toBeGreaterThan(0); expect(c.perRun, c.id).toBeGreaterThan(0);
      expect(c.stats.length, c.id).toBeGreaterThan(0);
      for (const k of c.stats) expect(k, c.id).not.toMatch(/duration|time|sec|runs|score$/i);   // never time, never runs finished
      for (const m of c.modes) expect(CHALLENGE_MODES, c.id).toContain(m);
    }
    expect(DAILY_POOL.find((c) => c.id === 'd-1v1-clean-5')!.text).toBe('Make 5 clean jump shots in 1v1');   // the plan's own example
    expect([...CHALLENGE_MODES].sort()).toEqual(['dunkContest', 'hoops1v1', 'hoops3v3', 'threePoint']);
  });
});

describe('progress updates correctly in play', () => {
  it('a run adds what the player did, run after run, up to the target, and says when it is just done', () => {
    const [c] = dailyChallenges(utcDay(T));
    let s = emptyChallengeState(T);
    const first = countRun(s, run(c, 1, 'a'), T); s = first.state;
    expect(first.moves).toEqual([expect.objectContaining({ id: c.id, before: 0, after: 1, target: c.target, justDone: false })]);
    expect(progressOf(s, c.id)).toBe(1);
    const second = countRun(s, run(c, c.target, 'b'), T); s = second.state;
    expect(second.moves.find((m) => m.id === c.id)).toMatchObject({ before: 1, after: c.target, justDone: true });
    const view = challengeView(s, T).daily.find((x) => x.id === c.id)!;
    expect([view.progress, view.done]).toEqual([c.target, true]);
    // a third run cannot take it past the target or mark it done twice
    expect(countRun(s, run(c, 3, 'c'), T).moves.find((m) => m.id === c.id)).toBeUndefined();
  });
  it('a run in another mode, or of another stat, moves nothing', () => {
    const [c] = dailyChallenges(utcDay(T));
    const s = emptyChallengeState(T);
    expect(countRun(s, { ...run(c, 5, 'a'), mode: 'soccer' }, T).moves).toEqual([]);
    expect(countRun(s, { ...run(c, 5, 'a'), stats: { somethingElse: 99 } }, T).moves).toEqual([]);
  });
  it('a challenge that sums two stats (stops = steals + blocks) adds both', () => {
    const c = WEEKLY_POOL.find((x) => x.id === 'w-hoops-stops-12')!;
    const at = [...Array(400).keys()].map((i) => T + i * 7 * DAY).find((t) => weeklyChallenges(utcWeek(t)).some((x) => x.id === c.id))!;
    const out = countRun(emptyChallengeState(at), { mode: 'hoops3v3', accepted: true, sessionId: 'a', score: 21, stats: { steals: 2, blocks: 3 } }, at);
    expect(out.moves.find((m) => m.id === c.id)).toMatchObject({ before: 0, after: 5 });
  });
  it('a new day clears the daily counts and keeps the week; a new week clears both; the bests stay', () => {
    const [d] = dailyChallenges(utcDay(T)); const [w] = weeklyChallenges(utcWeek(T));
    let s = countRun(emptyChallengeState(T), run(d, 2, 'a'), T).state;
    s = countRun(s, { ...run(w, 2, 'b'), score: 15 }, T).state;
    const weeklyBefore = s.weekly[w.id];
    expect(weeklyBefore).toBeGreaterThan(0);
    const next = rollover(s, T + DAY);
    expect(next.daily).toEqual({}); expect(next.weekly[w.id]).toBe(weeklyBefore); expect(next.day).toBe('2026-12-23');
    const nextWeek = rollover(s, T + 7 * DAY);
    expect(nextWeek.daily).toEqual({}); expect(nextWeek.weekly).toEqual({}); expect(nextWeek.week).toBe('2026-12-28');
    expect(nextWeek.bests).toEqual(s.bests);
    expect(Object.keys(s.bests).length).toBeGreaterThan(0);
    expect(rollover(s, T)).toBe(s);   // the same day: the same object, nothing rewritten
  });
  it('the best accepted score per mode is kept, and only ever rises', () => {
    let s = emptyChallengeState(T);
    s = countRun(s, { mode: 'threePoint', accepted: true, sessionId: 'a', score: 18, stats: {} }, T).state;
    s = countRun(s, { mode: 'threePoint', accepted: true, sessionId: 'b', score: 12, stats: {} }, T).state;
    s = countRun(s, { mode: 'threePoint', accepted: true, sessionId: 'c', score: 22.9, stats: {} }, T).state;
    s = countRun(s, { mode: 'soccer', accepted: true, sessionId: 'd', score: 5, stats: {} }, T).state;
    s = countRun(s, { mode: 'hoops1v1', accepted: true, sessionId: 'e', score: 1e9, stats: {} }, T).state;   // a junk number is not kept
    s = countRun(s, { mode: 'hoops1v1', accepted: false, sessionId: 'f', score: 11, stats: {} }, T).state;  // a refused run is not kept
    expect(s.bests).toEqual({ threePoint: 22 });
  });
});

describe('survives reload', () => {
  it('written, read back by a fresh page, identical; and it keeps counting from there', () => {
    const [c] = dailyChallenges(utcDay(T));
    const store = mem();
    const s = countRun(emptyChallengeState(T), run(c, 2, 'a'), T).state;
    writeChallengeState(s, store);
    const back = readChallengeState(T, store);                                  // the reload
    expect(back).toEqual(s);
    expect(progressOf(back, c.id)).toBe(Math.min(c.target, 2));
    const more = countRun(back, run(c, 1, 'b'), T).state;
    expect(progressOf(more, c.id)).toBe(Math.min(c.target, 3));
    expect(countRun(back, run(c, 1, 'a'), T).moves).toEqual([]);                // the run counted before the reload is still remembered
  });
  it('read on a later day: yesterday\'s daily counts are gone, the week\'s stay', () => {
    const [d] = dailyChallenges(utcDay(T)); const [w] = weeklyChallenges(utcWeek(T));
    const store = mem();
    let s = countRun(emptyChallengeState(T), run(d, 2, 'a'), T).state;
    s = countRun(s, run(w, 2, 'b'), T).state;
    writeChallengeState(s, store);
    const back = readChallengeState(T + DAY, store);
    expect(back.daily).toEqual({}); expect(back.weekly[w.id]).toBe(s.weekly[w.id]);
  });
  it('junk, another version, unknown ids, negative numbers and blocked storage all read as a clean, safe state', () => {
    const fresh = emptyChallengeState(T);
    expect(readChallengeState(T, mem({ [CHALLENGE_STORE_KEY]: '{not json' }))).toEqual(fresh);
    expect(readChallengeState(T, mem({ [CHALLENGE_STORE_KEY]: JSON.stringify({ v: 2, daily: { 'd-1v1-clean-5': 5 } }) }))).toEqual(fresh);
    expect(readChallengeState(T, null)).toEqual(fresh);
    const blocked: ChallengeStorage = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    expect(readChallengeState(T, blocked)).toEqual(fresh);
    expect(() => writeChallengeState(fresh, blocked)).not.toThrow();
    const dirty = { v: 1, day: utcDay(T), week: utcWeek(T), daily: { 'd-1v1-clean-5': -4, nope: 9, 'd-3v3-assists-3': 2.9 }, weekly: { 'w-1v1-makes-25': 'x' }, seen: ['a', 7, ''], bests: { hoops1v1: 11, soccer: 3, threePoint: -2 }, name: 'someone' };
    const read = readChallengeState(T, mem({ [CHALLENGE_STORE_KEY]: JSON.stringify(dirty) }));
    expect(read).toEqual({ v: 1, day: utcDay(T), week: utcWeek(T), daily: { 'd-3v3-assists-3': 2 }, weekly: {}, seen: ['a'], bests: { hoops1v1: 11 } });
  });
  it('a tampered count above the target still reads as the target, never more', () => {
    const [c] = dailyChallenges(utcDay(T));
    const s: ChallengeState = { ...emptyChallengeState(T), daily: { [c.id]: 9999 } };
    expect(progressOf(s, c.id)).toBe(c.target);
  });
});

describe('cannot be farmed by idling', () => {
  it('an idle run adds nothing: a long run with no events, however long, however many times', () => {
    let s = emptyChallengeState(T);
    for (let i = 0; i < 50; i++) {
      for (const mode of CHALLENGE_MODES) {
        const out = countRun(s, { mode, accepted: true, sessionId: `idle-${mode}-${i}`, score: 0, stats: { duration: 3600, perfSec: 3600, fga: 0, fgm: 0, perfGreens: 0, assists: 0, perfPasses: 0, steals: 0, blocks: 0, points: 0, makes: 0, misses: 0 } }, T);
        expect(out.moves).toEqual([]);
        s = out.state;
      }
    }
    const v = challengeView(s, T);
    expect([...v.daily, ...v.weekly].every((c) => c.progress === 0 && !c.done)).toBe(true);
    expect(s.bests).toEqual({});
  });
  it('a run the server did not accept adds nothing, whatever its stats say', () => {
    const [c] = dailyChallenges(utcDay(T));
    const s = emptyChallengeState(T);
    expect(countRun(s, { ...run(c, 5, 'a'), accepted: false }, T).moves).toEqual([]);
    expect(countRun(s, { ...run(c, 5, 'a'), sessionId: null }, T).moves).toEqual([]);
    expect(countRun(s, { ...run(c, 5, 'a'), sessionId: '  ' }, T).moves).toEqual([]);
  });
  it('the end card calls a run accepted only when the server answered, paid it and gave it an id', () => {
    const r = { score: 11, stats: { fgm: 5 } };
    expect(runForChallenges('hoops1v1', r, null, null).accepted).toBe(false);                                   // no answer yet, or offline
    expect(runForChallenges('hoops1v1', r, null, { sessionId: 's1', noPlay: true }).accepted).toBe(false);        // NO PLAY: the idle run
    expect(runForChallenges('hoops1v1', r, null, { sessionId: 's1', unpaid: 'SCORE_INVALID' }).accepted).toBe(false);
    expect(runForChallenges('hoops1v1', r, null, { sessionId: 's1', unpaid: 'PLAYTEST' }).accepted).toBe(false);
    expect(runForChallenges('hoops1v1', r, null, { sessionId: null }).accepted).toBe(false);
    expect(runForChallenges('hoops1v1', r, null, {}).accepted).toBe(false);
    const ok = runForChallenges('hoops1v1', r, { perfGreens: 4, fgm: 99 }, { sessionId: 's1' });
    expect(ok.accepted).toBe(true);
    expect(ok.stats).toEqual({ fgm: 5, perfGreens: 4 });   // the live tally adds only its perf keys; the run's own stats win
  });
  it('one run counts once, however often the card mounts or the page reloads', () => {
    const [c] = dailyChallenges(utcDay(T));
    let s = countRun(emptyChallengeState(T), run(c, 1, 'same'), T).state;
    for (let i = 0; i < 20; i++) { const out = countRun(s, run(c, 1, 'same'), T); expect(out.moves).toEqual([]); s = out.state; }
    expect(progressOf(s, c.id)).toBe(1);
    expect(s.seen).toEqual(['same']);
  });
  it('one run can add at most its cap, so one junk number cannot finish a week', () => {
    const c = WEEKLY_POOL.find((x) => x.id === 'w-3pt-points-60')!;
    const at = [...Array(400).keys()].map((i) => T + i * 7 * DAY).find((t) => weeklyChallenges(utcWeek(t)).some((x) => x.id === c.id))!;
    const out = countRun(emptyChallengeState(at), { mode: 'threePoint', accepted: true, sessionId: 'a', score: 30, stats: { points: 1e9 } }, at);
    expect(out.moves.find((m) => m.id === c.id)).toMatchObject({ after: c.perRun, justDone: false });
    for (const p of [...DAILY_POOL, ...WEEKLY_POOL].filter((x) => x.period === 'week')) expect(p.perRun, p.id).toBeLessThan(p.target);
    expect(countRun(emptyChallengeState(at), { mode: 'threePoint', accepted: true, sessionId: 'b', score: 1, stats: { points: Number.NaN } }, at).moves).toEqual([]);
    expect(countRun(emptyChallengeState(at), { mode: 'threePoint', accepted: true, sessionId: 'c', score: 1, stats: { points: -50 } }, at).moves).toEqual([]);
  });
  it('the remembered run ids are bounded', () => {
    let s = emptyChallengeState(T);
    for (let i = 0; i < SEEN_MAX + 25; i++) s = countRun(s, { mode: 'soccer', accepted: true, sessionId: `r${i}`, score: 0, stats: {} }, T).state;
    expect(s.seen.length).toBe(SEEN_MAX);
    expect(s.seen[s.seen.length - 1]).toBe(`r${SEEN_MAX + 24}`);
  });
});

describe('pays nothing', () => {
  it('the challenge code grants nothing, posts nothing, and no payout reads it', () => {
    for (const f of ['lib/progress/challenges.ts', 'components/progress/challenges-card.tsx']) {
      const src = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');   // code, not the comments that explain it
      expect(src, f).not.toMatch(/fetch\(|sendBeacon|XMLHttpRequest|applyLc|wallet|grant|ownedWearable|shards|credits|coins|\bxp\b/i);
    }
    for (const f of ['lib/session-payout.ts', 'app/api/sessions/route.ts', 'lib/season/season-service.ts', 'lib/goals/daily-goals-db.ts']) {
      expect(readFileSync(f, 'utf8'), f).not.toMatch(/progress\/challenges/);
    }
  });
  it('ships on (owner, 2026-12-30: turn those switches on)', () => {
    expect(PROGRESS_CHALLENGES).toBe(1);
    expect(challengesOn()).toBe(true);
  });
});
