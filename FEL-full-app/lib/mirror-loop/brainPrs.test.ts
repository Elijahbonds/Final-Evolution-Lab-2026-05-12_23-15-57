// QUALITY WAVE 15 (ledger pass 6, item #62): the Athlete Brain's personal records, read from what the device already holds. The
// brain's two rules hold: every record once, and a link only to the saved record it was read from. Data only: nothing is seen.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { FEEL_KNOBS } from '@/lib/feel-panel/knobs';
import { buildBrain, panelFor, recordsFromDevice, type DeviceSources } from './athleteBrain';
import { MIRROR_LOOP_BRAIN_RECORDS, brainRecordsOn, personalRecords, weekOf } from './brainPrs';
import type { StrainLogEntry } from './strainMap';

const DAY0 = Date.UTC(2026, 11, 1, 18);   // 2026-12-01, a Tuesday
const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10);
const set = (daysOn: number, value: number) => ({ at: DAY0 + daysOn * 86_400_000, value });
const workout = (id: string, day: string, area: StrainLogEntry['area'], minutes: number, note?: string): StrainLogEntry => ({ id, day, area, effort: 5, minutes, ...(note ? { note } : {}) });
const src = (o: Partial<DeviceSources> = {}): DeviceSources => ({ dayOf, today: '2026-12-28', ...o });

describe('athleteBrain.records', () => {
  it('ships ON (owner, 2026-12-30: turn those switches on), in its own group; the pinned Mirror & coaching loop group is untouched', () => {
    expect(MIRROR_LOOP_BRAIN_RECORDS).toBe(1);
    expect(brainRecordsOn()).toBe(true);
    const k = FEEL_KNOBS.find((x) => x.id === 'athleteBrain.records')!;
    expect([k.def, k.group, k.source]).toEqual([1, 'Mirror & coaching loop · brain records (wave 15)', 'lib/mirror-loop/brainPrs.ts MIRROR_LOOP_BRAIN_RECORDS']);
    expect(FEEL_KNOBS.filter((x) => x.group === k.group).length).toBe(1);
  });
  it('the panel adds them only under the switch, from the same sources it already reads', () => {
    const panel = fs.readFileSync(path.resolve(__dirname, '../../components/mirror-loop/athlete-brain.tsx'), 'utf8');
    expect(panel).toContain('setRecs(brainRecordsOn() ? [...recordsFromDevice(src), ...personalRecords(src)] : recordsFromDevice(src));');
  });
  it('reads no storage, no network and no clock of its own', () => {
    const code = fs.readFileSync(path.resolve(__dirname, 'brainPrs.ts'), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    expect(code).not.toMatch(/localStorage|sessionStorage|fetch\(|XMLHttpRequest|Date\.now|new Date\(\)/);
  });
});

describe('the best kept Mirror set', () => {
  it('clean reps: the highest share is the best, named in the movement\'s own words, linked to the set that set it', () => {
    const s = src({ mirror: { squat: [set(0, 0.5), set(3, 0.875), set(7, 0.75)] } });
    const prs = personalRecords(s);
    expect(prs).toEqual([{ id: 'pr:mirror:squat', kind: 'pr', day: '2026-12-04', title: 'Best squat set: clean reps 88%', detail: 'Of 3 sets kept on this device.', refs: [`mirror:squat:${set(3, 0).at}`] }]);
  });
  it('the press and row counts things to fix per rep: the LOWEST is the best', () => {
    const prs = personalRecords(src({ mirror: { pressRow: [set(0, 1.4), set(2, 0.6), set(5, 0.9)] } }));
    expect(prs[0]).toMatchObject({ id: 'pr:mirror:pressRow', title: 'Best press and row set: things to fix per rep 0.6', refs: [`mirror:pressRow:${set(2, 0).at}`] });
  });
  it('a tie goes to the earliest set; one kept set is not a best of anything; junk entries are not read', () => {
    expect(personalRecords(src({ mirror: { lunge: [set(4, 0.8), set(1, 0.8), set(6, 0.7)] } }))[0].refs).toEqual([`mirror:lunge:${set(1, 0).at}`]);
    expect(personalRecords(src({ mirror: { hinge: [set(0, 0.9)] } }))).toEqual([]);
    expect(personalRecords(src({ mirror: { pushup: [set(0, 0.9), { at: Number.NaN, value: 1 }, null as unknown as { at: number; value: number }] } }))).toEqual([]);
    expect(personalRecords(src({ mirror: { notAMovement: [set(0, 1), set(1, 1)] } }))).toEqual([]);
  });
});

describe('the workout log', () => {
  const log = [
    workout('a', '2026-12-01', 'legs', 30), workout('b', '2026-12-03', 'legs', 55, 'Felt strong'), workout('c', '2026-12-04', 'push', 20),
    workout('d', '2026-12-10', 'legs', 55), workout('e', '2026-12-12', 'core', 15), workout('f', '2026-12-13', 'core', 25),
  ];
  it('a court session is not called a "session session"', () => {
    const court = [workout('x', '2026-12-01', 'court', 40), workout('y', '2026-12-02', 'court', 60)];
    expect(personalRecords(src({ workouts: court })).map((p) => p.title)).toContain('Longest Court session: 60 min');
  });
  it('the longest session per area (the earliest on a tie), only where there are two or more', () => {
    const prs = personalRecords(src({ workouts: log })).filter((p) => p.id.startsWith('pr:workout:'));
    expect(prs.map((p) => [p.id, p.title, p.day, p.refs])).toEqual([
      ['pr:workout:legs', 'Longest Legs session: 55 min', '2026-12-03', ['workout:b']],
      ['pr:workout:core', 'Longest Core session: 25 min', '2026-12-13', ['workout:f']],
    ]);   // push has one session: no record yet
  });
  it('the most sessions in one week, Monday to Sunday, linked to exactly those sessions', () => {
    const week = personalRecords(src({ workouts: log })).find((p) => p.id === 'pr:week')!;
    expect(week).toMatchObject({ title: 'Most sessions in a week: 3', day: '2026-11-30', detail: 'The week of 2026-11-30.' });
    expect(week.refs).toEqual(['workout:a', 'workout:b', 'workout:c']);   // the week of 12-07 has three too: the earlier week on a tie
    expect(personalRecords(src({ workouts: [workout('a', '2026-12-01', 'legs', 30), workout('b', '2026-12-09', 'push', 30)] })).some((p) => p.id === 'pr:week')).toBe(false);
  });
  it('weekOf: a Monday is its own week, a Sunday belongs to the Monday before, junk is null', () => {
    expect(weekOf('2026-11-30')).toBe('2026-11-30'); expect(weekOf('2026-12-06')).toBe('2026-11-30'); expect(weekOf('2026-12-07')).toBe('2026-12-07');
    expect(weekOf('2027-01-01')).toBe('2026-12-28'); expect(weekOf('last tuesday')).toBeNull();
  });
});

describe('in the brain: the two rules hold', () => {
  const s = src({
    mirror: { squat: [set(0, 0.5), set(3, 0.875)] },
    workouts: [workout('a', '2026-12-01', 'legs', 30), workout('b', '2026-12-03', 'legs', 55, 'Felt strong')],
    screen: { checks: [], jumpBestIn: 24 },
  });
  const base = recordsFromDevice(s), prs = personalRecords(s);
  const graph = buildBrain([...base, ...prs]);

  it('every personal record is one point, once, and none collides with a record the brain already had', () => {
    const ids = [...base, ...prs].map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(graph.points.filter((p) => p.kind === 'pr').map((p) => p.id).sort()).toEqual(['pr:jump', 'pr:mirror:squat', 'pr:week', 'pr:workout:legs']);
    expect(buildBrain([...base, ...prs, ...prs]).points.length).toBe(graph.points.length);   // handed in twice: still once
  });
  it('every link a personal record has is to a saved record that is in the brain: no ref is dropped, none is invented', () => {
    const have = new Set(base.map((r) => r.id));
    for (const p of prs) { expect(p.refs!.length, p.id).toBeGreaterThan(0); for (const ref of p.refs!) expect(have.has(ref), `${p.id} -> ${ref}`).toBe(true); }
    const linksOf = (id: string) => graph.links.filter((l) => l.a === id || l.b === id).map((l) => (l.a === id ? l.b : l.a)).sort();
    expect(linksOf('pr:mirror:squat')).toEqual([`mirror:squat:${set(3, 0).at}`]);
    expect(linksOf('pr:workout:legs')).toEqual(['workout:b']);
    expect(linksOf('pr:week')).toEqual(['workout:a', 'workout:b']);
  });
  it('tapping a personal record opens the session that set it; tapping that session shows the record and its note', () => {
    expect(panelFor(graph, 'pr:workout:legs')!.groups.map((g) => [g.kind, g.points.map((p) => p.id)])).toEqual([['session', ['workout:b']]]);
    const session = panelFor(graph, 'workout:b')!;
    expect(session.groups.find((g) => g.kind === 'pr')!.points.map((p) => p.id).sort()).toEqual(['pr:week', 'pr:workout:legs']);
    expect(session.groups.find((g) => g.kind === 'note')!.points.map((p) => p.title)).toEqual(['Felt strong']);
  });
  it('CONTROL: without them the brain is exactly what it was', () => {
    const plain = buildBrain(base);
    expect(plain.points.filter((p) => p.kind === 'pr').map((p) => p.id)).toEqual(['pr:jump']);
    expect(JSON.stringify(buildBrain(recordsFromDevice(s)))).toBe(JSON.stringify(plain));
  });
  it('nothing on the device: no records, no points', () => {
    expect(personalRecords(src())).toEqual([]);
  });
});
