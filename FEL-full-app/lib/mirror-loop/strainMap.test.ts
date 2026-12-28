// quality pass 6, item #59, the proof: with fixed test logs each muscle is shaded to the expected level and the 7-day totals match
// the logged sessions exactly. Labels: "Worked hard", "Recovering", "Rested".
import { describe, expect, it } from 'vitest';
import {
  AREAS, AREA_IDS, FADE_DAYS, LEVEL_LABEL, MIRROR_MUSCLES, MUSCLES, MUSCLE_IDS, RECOVERING_MIN, STRAIN_KINDS, STRAIN_LOG_CAP, STRAIN_STORE_KEY, WORKED_HARD_MIN,
  addEntry, emptyStrainState, fade, levelOf, mirrorSessions, muscleStrain, readStrainState, sessionsOf, strainSummary, writeStrainState, type MuscleId, type StrainSession,
} from './strainMap';

const TODAY = '2026-12-22';
const s = (day: string, kind: StrainSession['kind'], muscles: MuscleId[], effort: number, minutes: number, source: StrainSession['source'] = 'log'): StrainSession => ({ day, kind, muscles, effort, minutes, source });
/** THE FIXED LOG. */
const LOG: StrainSession[] = [
  s('2026-12-22', 'lift', ['quads', 'glutes', 'hamstrings'], 3, 50),      // today, hard legs
  s('2026-12-21', 'plyo', ['quads', 'calves'], 2, 20),                    // yesterday, jumps
  s('2026-12-20', 'court', ['calves', 'hipFlexors'], 2, 60),              // 2 days ago, court
  s('2026-12-19', 'lift', ['chest', 'shoulders', 'triceps'], 3, 45),      // 3 days ago, push
  s('2026-12-18', 'lift', ['lats', 'biceps'], 3, 40),                     // 4 days ago: faded out of the map, still in the 7 days
  s('2026-12-16', 'court', ['quads'], 1, 30),                             // 6 days ago: the first day of the 7
  s('2026-12-15', 'lift', ['abs'], 3, 25),                                // 7 days ago: outside the 7
];
const level = (rows: ReturnType<typeof muscleStrain>, id: MuscleId) => rows.find((m) => m.id === id)!;

describe('#59 the muscle map', () => {
  it('the three labels are the plan\'s words, exactly', () => {
    expect(LEVEL_LABEL).toEqual({ worked: 'Worked hard', recovering: 'Recovering', rested: 'Rested' });
  });

  it('the fade: all of it today, a quarter less each day, none from day 4, none for a day that has not come', () => {
    expect([0, 1, 2, 3, 4, 9].map(fade)).toEqual([1, 0.75, 0.5, 0.25, 0, 0]);
    expect(fade(-1)).toBe(0);
    expect(FADE_DAYS).toBe(4);
    expect([WORKED_HARD_MIN, WORKED_HARD_MIN - 0.01, RECOVERING_MIN, RECOVERING_MIN - 0.01, 0].map(levelOf)).toEqual(['worked', 'recovering', 'recovering', 'rested', 'rested']);
  });

  it('THE PROOF: the fixed log shades every muscle to the expected level', () => {
    const rows = muscleStrain(LOG, TODAY);
    const got = Object.fromEntries(rows.map((m) => [m.id, [m.total, m.level]]));
    expect(got).toEqual({
      shoulders: [0.75, 'recovering'],      // 3 x 0.25
      chest: [0.75, 'recovering'],
      biceps: [0, 'rested'],                // 4 days ago: faded out
      abs: [0, 'rested'],
      hipFlexors: [1, 'recovering'],        // 2 x 0.5
      quads: [4.5, 'worked'],               // 3 x 1 + 2 x 0.75
      shins: [0, 'rested'],
      upperBack: [0, 'rested'],
      lats: [0, 'rested'],
      triceps: [0.75, 'recovering'],
      lowerBack: [0, 'rested'],
      glutes: [3, 'worked'],
      hamstrings: [3, 'worked'],
      calves: [2.5, 'worked'],              // 2 x 0.75 + 2 x 0.5
    });
    expect(rows.map((m) => m.id).sort()).toEqual([...MUSCLE_IDS].sort());     // every muscle, once
    for (const m of rows) expect(m.levelLabel).toBe(LEVEL_LABEL[m.level]);
    expect(level(rows, 'quads').sessions.map((x) => x.day)).toEqual(['2026-12-22', '2026-12-21']);   // the sessions behind it, newest first
  });

  it('THE PROOF: the 7-day totals match the logged sessions exactly, split by lifts, plyometrics and court work', () => {
    const sum = strainSummary(LOG, TODAY);
    expect([sum.from, sum.to]).toEqual(['2026-12-16', '2026-12-22']);
    expect(sum.kinds).toEqual([
      { kind: 'lift', label: 'Lifts', sessions: 3, minutes: 135, effort: 9 },           // 50 + 45 + 40
      { kind: 'plyo', label: 'Plyometrics', sessions: 1, minutes: 20, effort: 2 },
      { kind: 'court', label: 'Court work', sessions: 2, minutes: 90, effort: 3 },      // 60 + 30
    ]);
    expect([sum.sessions, sum.minutes]).toEqual([6, 245]);
    // against the log, counted by hand a second way
    const inWindow = LOG.filter((x) => x.day >= '2026-12-16' && x.day <= TODAY);
    expect(sum.sessions).toBe(inWindow.length);
    expect(sum.minutes).toBe(inWindow.reduce((a, x) => a + x.minutes, 0));
    expect(sum.kinds.reduce((a, k) => a + k.sessions, 0)).toBe(sum.sessions);
    expect(sum.kinds.reduce((a, k) => a + k.minutes, 0)).toBe(sum.minutes);
    expect(sum.kinds.map((k) => k.kind)).toEqual(STRAIN_KINDS);
  });

  it('no logs: every muscle rested, every total zero; junk rows and future days count nothing', () => {
    expect(muscleStrain([], TODAY).every((m) => m.level === 'rested' && m.total === 0)).toBe(true);
    expect(strainSummary([], TODAY)).toMatchObject({ sessions: 0, minutes: 0 });
    const junk = [null, 'x', { day: '2026-02-30', kind: 'lift', muscles: ['quads'], effort: 3, minutes: 10 }, { day: TODAY, kind: 'swim', muscles: ['quads'], effort: 3, minutes: 10 },
      { day: TODAY, kind: 'lift', muscles: ['wings'], effort: 3, minutes: 10 }, { day: TODAY, kind: 'lift', muscles: ['quads'], effort: 9, minutes: 10 }, s('2026-12-25', 'lift', ['quads'], 3, 30)];
    expect(muscleStrain(junk, TODAY).every((m) => m.total === 0)).toBe(true);
    expect(strainSummary(junk, TODAY).sessions).toBe(0);
  });

  it('a Mirror set this phone keeps lights its movement\'s muscles as a light lift', () => {
    const at = Date.UTC(2026, 11, 22, 20);
    const got = mirrorSessions({ squat: [{ at }], pushup: [{ at }], unknownMove: [{ at }], hinge: null }, () => TODAY);
    expect(got.map((x) => [x.kind, x.source, x.effort, x.muscles])).toEqual([['lift', 'mirror', 1, MIRROR_MUSCLES.squat], ['lift', 'mirror', 1, MIRROR_MUSCLES.pushup]]);
    expect(level(muscleStrain(got, TODAY), 'quads')).toMatchObject({ total: 1, level: 'recovering' });
    expect(strainSummary(got, TODAY).kinds[0]).toMatchObject({ kind: 'lift', sessions: 2 });
  });

  it('every area and every Mirror movement names real muscles, and every muscle is on one side of the diagram', () => {
    for (const a of AREA_IDS) { expect(AREAS[a].muscles.length).toBeGreaterThan(0); for (const m of AREAS[a].muscles) expect(MUSCLE_IDS).toContain(m); expect(STRAIN_KINDS).toContain(AREAS[a].kind); }
    for (const list of Object.values(MIRROR_MUSCLES)) for (const m of list) expect(MUSCLE_IDS).toContain(m);
    expect(MUSCLES.filter((m) => m.side === 'front')).toHaveLength(7);
    expect(MUSCLES.filter((m) => m.side === 'back')).toHaveLength(7);
    expect(new Set(MUSCLE_IDS).size).toBe(14);
  });
});

describe('#59 the device log', () => {
  const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, m }; };
  it('an entry is kept on the device under one key, read back the same, and feeds the map', () => {
    const st = mem();
    let state = addEntry(emptyStrainState(), { day: TODAY, area: 'legs', effort: 3, minutes: 45, note: '  heavy squats  ' });
    state = addEntry(state, { day: TODAY, area: 'legs', effort: 1, minutes: 10 });
    writeStrainState(state, st);
    expect([...st.m.keys()]).toEqual([STRAIN_STORE_KEY]);
    const back = readStrainState(st);
    expect(back).toEqual(state);
    expect(back.entries.map((e) => e.id)).toEqual([`${TODAY}:legs:1`, `${TODAY}:legs:2`]);
    expect(back.entries[0].note).toBe('heavy squats');
    expect(level(muscleStrain(sessionsOf(back), TODAY), 'quads')).toMatchObject({ total: 4, level: 'worked' });
    expect(strainSummary(sessionsOf(back), TODAY).kinds[0]).toMatchObject({ sessions: 2, minutes: 55 });
  });
  it('a bad entry is refused (the state is the same object), and corrupt storage reads as empty', () => {
    const state = emptyStrainState();
    for (const bad of [{ day: 'x', area: 'legs', effort: 2, minutes: 10 }, { day: TODAY, area: 'wings', effort: 2, minutes: 10 }, { day: TODAY, area: 'legs', effort: 0, minutes: 10 }, { day: TODAY, area: 'legs', effort: 2, minutes: 0 }, { day: TODAY, area: 'legs', effort: 2, minutes: 9999 }]) {
      expect(addEntry(state, bad)).toBe(state);
    }
    for (const raw of ['{', 'null', '{"v":2,"entries":[]}', '{"v":1,"entries":"x"}']) expect(readStrainState({ getItem: () => raw, setItem: () => {} })).toEqual(emptyStrainState());
    expect(readStrainState(null)).toEqual(emptyStrainState());
    expect(readStrainState({ getItem: () => { throw new Error('blocked'); }, setItem: () => {} })).toEqual(emptyStrainState());
  });
  it('the log is capped', () => {
    let state = emptyStrainState();
    for (let i = 0; i < STRAIN_LOG_CAP + 15; i++) state = addEntry(state, { day: TODAY, area: 'core', effort: 1, minutes: 5 });
    expect(state.entries).toHaveLength(STRAIN_LOG_CAP);
  });
});
