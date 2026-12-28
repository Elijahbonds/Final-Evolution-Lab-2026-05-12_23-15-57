// quality pass 6, item #62: the Athlete Brain's graph. Every saved record is one point, once; a link exists only where a saved
// record names another saved record; opening a point lists every linked session, cue and note. (The 3D map is not built.)
import { describe, expect, it } from 'vitest';
import { BRAIN_KINDS, buildBrain, panelFor, recordsFromDevice, type BrainRecord } from './athleteBrain';

const RECORDS: BrainRecord[] = [
  { id: 's1', kind: 'session', title: 'Legs, 45 min', day: '2026-12-20' },
  { id: 's2', kind: 'session', title: 'Postural assessment', day: '2026-12-21' },
  { id: 'n1', kind: 'note', title: 'Knees felt strong', day: '2026-12-20', refs: ['s1'] },
  { id: 'f1', kind: 'finding', title: 'Hip drops (single-leg squat)', day: '2026-12-21', refs: ['s2'] },
  { id: 'c1', kind: 'cue', title: 'Keep your hips level.', day: '2026-12-21', refs: ['f1', 's2'] },
  { id: 'p1', kind: 'pr', title: 'Best jump: 24 in', day: '2026-12-21', refs: ['s2'] },
  { id: 'n2', kind: 'note', title: 'A note saved against nothing', day: '2026-12-19' },
];
const pairs = (g: ReturnType<typeof buildBrain>) => g.links.map((l) => `${l.a}-${l.b}`).sort();

describe('#62 the graph', () => {
  it('every record is one point, once, even when it arrives twice', () => {
    const g = buildBrain([...RECORDS, RECORDS[0], { ...RECORDS[2], title: 'a second copy' }]);
    expect(g.points.map((p) => p.id).sort()).toEqual(RECORDS.map((r) => r.id).sort());
    expect(new Set(g.points.map((p) => p.id)).size).toBe(g.points.length);
    expect(g.points.find((p) => p.id === 'n1')!.title).toBe('Knees felt strong');     // the first copy stands
  });

  it('links come ONLY from the saved refs: exactly these pairs, no more', () => {
    expect(pairs(buildBrain(RECORDS))).toEqual(['c1-f1', 'c1-s2', 'f1-s2', 'n1-s1', 'p1-s2']);
  });

  it('NO INVENTED LINK: the same day, the same words or the same kind link nothing', () => {
    const g = buildBrain([
      { id: 'a', kind: 'session', title: 'Legs day', day: '2026-12-20' },
      { id: 'b', kind: 'note', title: 'Legs day', day: '2026-12-20' },
      { id: 'c', kind: 'note', title: 'Legs day', day: '2026-12-20' },
    ]);
    expect(g.points).toHaveLength(3);
    expect(g.links).toEqual([]);
    expect(g.points.every((p) => p.links === 0)).toBe(true);
  });

  it('a ref to a record that is not there, a ref to itself and a repeated ref add no link', () => {
    const g = buildBrain([
      { id: 'a', kind: 'session', title: 'A' },
      { id: 'b', kind: 'note', title: 'B', refs: ['a', 'a', 'ghost', 'b'] },
      { id: 'c', kind: 'cue', title: 'C', refs: ['b'] },
      { id: 'd', kind: 'note', title: 'D', refs: ['c', 'b'] },
      { id: 'e', kind: 'note', title: 'E', refs: 'a' as unknown as string[] },
    ]);
    expect(pairs(g)).toEqual(['a-b', 'b-c', 'b-d', 'c-d']);
    // both directions saved: still one link
    expect(buildBrain([{ id: 'x', kind: 'note', title: 'X', refs: ['y'] }, { id: 'y', kind: 'cue', title: 'Y', refs: ['x'] }]).links).toEqual([{ a: 'x', b: 'y' }]);
  });

  it('every link joins two points that are in the graph, and the link counts add up', () => {
    const g = buildBrain(RECORDS);
    const ids = new Set(g.points.map((p) => p.id));
    for (const l of g.links) { expect(ids.has(l.a)).toBe(true); expect(ids.has(l.b)).toBe(true); expect(l.a).not.toBe(l.b); }
    expect(g.points.reduce((n, p) => n + p.links, 0)).toBe(g.links.length * 2);
    expect(g.points.find((p) => p.id === 'n2')!.links).toBe(0);
  });

  it('junk records are not points', () => {
    const g = buildBrain([null, 'x', {}, { id: '', kind: 'note', title: 'no id' }, { id: 'k', kind: 'dream', title: 'bad kind' }, { id: 't', kind: 'note', title: '  ' }, { id: 'ok', kind: 'note', title: 'fine' }]);
    expect(g.points.map((p) => p.id)).toEqual(['ok']);
  });

  it('the flat layout is fixed by the records: the same records give the same map, inside the box, no two points on one spot', () => {
    const a = buildBrain(RECORDS), b = buildBrain([...RECORDS].reverse());
    expect(a.points).toEqual(b.points);
    for (const p of a.points) { expect(p.x).toBeGreaterThan(0); expect(p.x).toBeLessThan(1); expect(p.y).toBeGreaterThan(0); expect(p.y).toBeLessThan(1); }
    expect(new Set(a.points.map((p) => `${p.x},${p.y}`)).size).toBe(a.points.length);
  });

  it('the panel: tapping a point lists EVERY linked session, cue and note, grouped; nothing unlinked', () => {
    const g = buildBrain(RECORDS);
    const s2 = panelFor(g, 's2')!;
    expect(s2.total).toBe(3);
    expect(s2.groups.map((x) => [x.kind, x.points.map((p) => p.id)])).toEqual([['pr', ['p1']], ['finding', ['f1']], ['cue', ['c1']]]);
    const f1 = panelFor(g, 'f1')!;
    expect(f1.groups.flatMap((x) => x.points.map((p) => p.id)).sort()).toEqual(['c1', 's2']);
    expect(panelFor(g, 'n2')).toMatchObject({ total: 0, groups: [] });
    expect(panelFor(g, 'nope')).toBeNull();
    for (const p of g.points) expect(panelFor(g, p.id)!.total).toBe(p.links);
    expect(s2.groups.every((x) => BRAIN_KINDS.includes(x.kind))).toBe(true);
  });
});

describe('#62 records from what the device holds', () => {
  const src = {
    workouts: [{ id: '2026-12-20:legs:1', day: '2026-12-20', area: 'legs' as const, effort: 3, minutes: 45, note: 'Knees felt strong' }, { id: '2026-12-21:court:1', day: '2026-12-21', area: 'court' as const, effort: 2, minutes: 60 }],
    mirror: { squat: [{ at: 1000, value: 0.8 }], hinge: null },
    screen: { checks: [{ id: 'sls.hipDrop', band: 'red' }, { id: 'ohs.depth', band: 'green' }, { id: 'not.a.check', band: 'red' }], jumpBestIn: 24 },
    dayOf: () => '2026-12-19', today: '2026-12-22',
  };
  it('one record per saved thing, and each ref names a record that was made beside it', () => {
    const recs = recordsFromDevice(src);
    expect(recs.map((r) => r.id)).toEqual(['workout:2026-12-20:legs:1', 'note:2026-12-20:legs:1', 'workout:2026-12-21:court:1', 'mirror:squat:1000', 'screen:latest', 'finding:sls.hipDrop', 'cue:sls.hipDrop', 'pr:jump']);
    const ids = new Set(recs.map((r) => r.id));
    for (const r of recs) for (const ref of r.refs ?? []) expect(ids.has(ref), `${r.id} -> ${ref}`).toBe(true);
    const g = buildBrain(recs);
    expect(g.points).toHaveLength(recs.length);
    expect(pairs(g)).toEqual(['cue:sls.hipDrop-finding:sls.hipDrop', 'finding:sls.hipDrop-screen:latest', 'note:2026-12-20:legs:1-workout:2026-12-20:legs:1', 'pr:jump-screen:latest']);
    // a workout with no note, and a Mirror set, are points with no link: nothing ties them to anything saved
    expect(g.points.find((p) => p.id === 'workout:2026-12-21:court:1')!.links).toBe(0);
    expect(g.points.find((p) => p.id === 'mirror:squat:1000')!.links).toBe(0);
  });
  it('nothing saved: no records, an empty graph', () => {
    expect(recordsFromDevice({ dayOf: () => 'x', today: '2026-12-22' })).toEqual([]);
    expect(buildBrain([])).toEqual({ points: [], links: [] });
  });
});
