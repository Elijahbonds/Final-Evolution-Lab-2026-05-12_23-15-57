import { describe, expect, it } from 'vitest';
import { CENSUS_KINDS, censusDiff, censusOf, isClean, leakWords, type SceneLike } from './sceneCensus';

const scene = (o: Partial<Record<'meshes' | 'materials' | 'textures' | 'transformNodes' | 'cameras' | 'lights', string[]>>
  & { pointer?: number; beforeRender?: number } = {}): SceneLike => ({
  meshes: (o.meshes ?? []).map((name) => ({ name })),
  materials: (o.materials ?? []).map((name) => ({ name })),
  textures: (o.textures ?? []).map((name) => ({ name })),
  transformNodes: (o.transformNodes ?? []).map((name) => ({ name })),
  cameras: (o.cameras ?? []).map((name) => ({ name })),
  lights: (o.lights ?? []).map((name) => ({ name })),
  onPointerObservable: { observers: Array.from({ length: o.pointer ?? 0 }, () => 1) },
  onBeforeRenderObservable: { observers: Array.from({ length: o.beforeRender ?? 0 }, () => 1) },
});

describe('the census counts, it does not merely list', () => {
  it('several objects of one name are several, not one', () => {
    const c = censusOf(scene({ materials: ['__agent_m_x', '__agent_m_x', '__agent_m_y'] }));
    expect(c.counts.materials).toEqual({ __agent_m_x: 2, __agent_m_y: 1 });
  });

  it('covers every kind a mount can add to a scene', () => {
    expect([...CENSUS_KINDS]).toEqual(['meshes', 'materials', 'textures', 'transformNodes', 'cameras', 'lights']);
    const c = censusOf(scene({ meshes: ['m'], materials: ['a'], textures: ['t'], transformNodes: ['n'], cameras: ['c'], lights: ['l'] }));
    for (const k of CENSUS_KINDS) expect(Object.keys(c.counts[k])).toHaveLength(1);
  });

  it('counts observers, which leak without ever appearing in a list of objects', () => {
    const c = censusOf(scene({ pointer: 4, beforeRender: 2 }));
    expect(c.pointerObservers).toBe(4);
    expect(c.beforeRenderObservers).toBe(2);
  });

  it('a scene with no observables at all is read as none, not as a crash', () => {
    const bare: SceneLike = { meshes: [], materials: [], textures: [], transformNodes: [], cameras: [], lights: [] };
    expect(censusOf(bare).pointerObservers).toBe(0);
    expect(censusOf({ ...bare, onPointerObservable: null }).pointerObservers).toBe(0);
    expect(censusOf({ ...bare, onPointerObservable: {} }).pointerObservers).toBe(0);
  });
});

describe('the diff is a multiset difference, not a set one', () => {
  it('nine of ten copies disposed is still a change, even though the name is still present', () => {
    // the trap: by set membership, "__agent_m_x is in both" reads as no change at all
    const before = censusOf(scene({ materials: Array.from({ length: 10 }, () => '__agent_m_x') }));
    const after = censusOf(scene({ materials: ['__agent_m_x'] }));
    expect(censusDiff(before, after).changed).toEqual([{ kind: 'materials', name: '__agent_m_x', by: -9 }]);
  });

  it('reports what arrived and what left, with the kind alongside the name', () => {
    const d = censusDiff(
      censusOf(scene({ meshes: ['hub'] })),
      censusOf(scene({ meshes: ['hub', 'yard'], textures: ['plate'] })),
    );
    expect(d.changed).toEqual([
      { kind: 'meshes', name: 'yard', by: 1 },
      { kind: 'textures', name: 'plate', by: 1 },
    ]);
  });

  it('the same name under two kinds is two findings, not one', () => {
    const d = censusDiff(censusOf(scene()), censusOf(scene({ meshes: ['x'], materials: ['x'] })));
    expect(d.changed.map((c) => c.kind)).toEqual(['materials', 'meshes']);
  });

  it('is ordered the same way every run, so two reports can be compared', () => {
    const after = censusOf(scene({ meshes: ['b', 'a'], textures: ['z'] }));
    expect(censusDiff(censusOf(scene()), after).changed.map((c) => `${c.kind}/${c.name}`))
      .toEqual(['meshes/a', 'meshes/b', 'textures/z']);
  });

  it('observer counts are differenced too', () => {
    const d = censusDiff(censusOf(scene({ pointer: 4 })), censusOf(scene({ pointer: 5, beforeRender: 1 })));
    expect(d.pointerObservers).toBe(1);
    expect(d.beforeRenderObservers).toBe(1);
  });
});

describe('clean means handed back exactly as found', () => {
  it('no change of any kind is clean', () => {
    const c = censusOf(scene({ meshes: ['hub'], pointer: 4 }));
    expect(isClean(censusDiff(c, c))).toBe(true);
  });

  it('something left behind is not clean', () => {
    expect(isClean(censusDiff(censusOf(scene()), censusOf(scene({ textures: ['__agent_plate_qa'] }))))).toBe(false);
  });

  it('something REMOVED that the guest did not create is not clean either — that is worse, not better', () => {
    expect(isClean(censusDiff(censusOf(scene({ meshes: ['hub'] })), censusOf(scene())))).toBe(false);
  });

  it('a leftover observer alone is not clean, though every object balances', () => {
    expect(isClean(censusDiff(censusOf(scene({ pointer: 4 })), censusOf(scene({ pointer: 5 }))))).toBe(false);
  });
});

describe('what a failure reads as', () => {
  it('names the count, the kind and the thing', () => {
    const d = censusDiff(censusOf(scene()), censusOf(scene({ textures: ['__agent_plate_qa', '__agent_plate_qa'] })));
    expect(leakWords(d)).toEqual(['+2 textures: __agent_plate_qa']);
  });

  it('says so when observers are what leaked', () => {
    const d = censusDiff(censusOf(scene({ pointer: 4 })), censusOf(scene({ pointer: 6 })));
    expect(leakWords(d)).toEqual(['+2 pointer observers']);
  });

  it('says nothing at all when nothing differs', () => {
    const c = censusOf(scene({ meshes: ['hub'] }));
    expect(leakWords(censusDiff(c, c))).toEqual([]);
  });
});
